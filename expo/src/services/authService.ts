import { signInWithCustomToken, signOut as firebaseSignOut } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../config/firebase";
import { uploadVerificationToCloudinary } from "./cloudinaryService";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  UserProfile,
} from "../types/auth";

export const OTP_WORKER_BASE_URL =
  process.env.EXPO_PUBLIC_OTP_WORKER_URL ?? "";

const OTP_REQUEST_PATH =
  process.env.EXPO_PUBLIC_OTP_REQUEST_PATH ?? "/request-otp";
const OTP_VERIFY_PATH =
  process.env.EXPO_PUBLIC_OTP_VERIFY_PATH ?? "/verify-otp";

function requireOtpWorkerUrl(): string {
  if (!OTP_WORKER_BASE_URL) {
    throw new Error(
      "OTP worker URL is not configured. Set EXPO_PUBLIC_OTP_WORKER_URL in your .env file."
    );
  }
  return OTP_WORKER_BASE_URL.replace(/\/+$/, "");
}

function extractApiError(data: Record<string, unknown>, fallback: string): string {
  if (typeof data?.detail === "string") return data.detail;
  if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
    return String(data.detail[0].msg);
  }
  if (typeof data?.message === "string") return data.message;
  if (typeof data?.error === "string") return data.error;
  return fallback;
}

export async function requestWhatsAppOtp(phoneNumber: string): Promise<void> {
  const baseUrl = requireOtpWorkerUrl();
  const response = await fetch(`${baseUrl}${OTP_REQUEST_PATH}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: phoneNumber }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractApiError(data, "Failed to send WhatsApp OTP."));
  }
}

export async function verifyWhatsAppOtpAndSignIn(
  phoneNumber: string,
  code: string
): Promise<UserProfile> {
  const baseUrl = requireOtpWorkerUrl();
  const response = await fetch(`${baseUrl}${OTP_VERIFY_PATH}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: phoneNumber, otp: code }),
  });

  const data = await response.json().catch(() => ({}));
  const customToken: string | undefined =
    data?.customToken || data?.custom_token || data?.token;

  if (!response.ok || !customToken) {
    throw new Error(
      extractApiError(data, "Invalid or expired WhatsApp OTP.")
    );
  }

  const credential = await signInWithCustomToken(auth, customToken);
  const uid = credential.user.uid;
  const userRef = doc(db, "users", uid);
  const snapshot = await getDoc(userRef);
  const now = new Date().toISOString();

  if (snapshot.exists()) {
    const existing = snapshot.data() as UserProfile;
    await updateDoc(userRef, {
      isPhoneVerified: true,
      updatedAt: now,
    });
    return { ...existing, uid, isPhoneVerified: true, updatedAt: now };
  }

  const newProfile: UserProfile = {
    uid,
    phoneNumber,
    fullName: "",
    isTenant: true,
    isLandlord: false,
    isAdmin: false,
    isPhoneVerified: true,
    activeMode: "tenant",
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(userRef, newProfile);
  return newProfile;
}

export async function switchUserRoleMode(
  uid: string,
  activeMode: ActiveRoleMode
): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    activeMode,
    updatedAt: new Date().toISOString(),
  });
}

export async function updateUserProfileName(
  uid: string,
  fullName: string
): Promise<void> {
  await updateDoc(doc(db, "users", uid), {
    fullName,
    updatedAt: new Date().toISOString(),
  });
}

export async function submitLandlordVerification(
  payload: LandlordVerificationPayload,
  applicantName: string,
  applicantPhone: string
): Promise<LandlordVerificationRecord> {
  const uploads = await Promise.all([
    uploadVerificationToCloudinary(payload.idFront, payload.userId, "id_front"),
    payload.idBack
      ? uploadVerificationToCloudinary(payload.idBack, payload.userId, "id_back")
      : Promise.resolve(null),
    uploadVerificationToCloudinary(
      payload.ownershipProof,
      payload.userId,
      "ownership_proof"
    ),
  ]);

  const validUploads = uploads.filter(
    (u): u is NonNullable<typeof u> => u !== null
  );
  const now = new Date().toISOString();

  const docData = {
    userId: payload.userId,
    applicantName,
    applicantPhone,
    documentType: payload.documentType,
    documentNumber: payload.documentNumber,
    documentUrls: validUploads.map((u) => u.secureUrl),
    cloudinaryPublicIds: validUploads.map((u) => u.publicId),
    status: "pending" as const,
    rejectionReason: null,
    submittedAt: now,
    reviewedAt: null,
  };

  const docRef = await addDoc(collection(db, "landlordVerifications"), docData);
  return { id: docRef.id, ...docData };
}

export async function fetchVerificationQueue(): Promise<
  LandlordVerificationRecord[]
> {
  const q = query(
    collection(db, "landlordVerifications"),
    orderBy("submittedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<LandlordVerificationRecord, "id">),
  }));
}

export async function fetchUserLatestVerification(
  userId: string
): Promise<LandlordVerificationRecord | null> {
  const q = query(
    collection(db, "landlordVerifications"),
    where("userId", "==", userId)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const sorted = snap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LandlordVerificationRecord, "id">),
    }))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return sorted[0] ?? null;
}

export async function approveLandlordVerification(
  verificationId: string,
  userId: string
): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all([
    updateDoc(doc(db, "landlordVerifications", verificationId), {
      status: "approved",
      rejectionReason: null,
      reviewedAt: now,
    }),
    updateDoc(doc(db, "users", userId), {
      isLandlord: true,
      updatedAt: now,
    }),
  ]);
}

export async function rejectLandlordVerification(
  verificationId: string,
  userId: string,
  reason: string
): Promise<void> {
  const now = new Date().toISOString();
  await Promise.all([
    updateDoc(doc(db, "landlordVerifications", verificationId), {
      status: "rejected",
      rejectionReason: reason,
      reviewedAt: now,
    }),
    updateDoc(doc(db, "users", userId), {
      isLandlord: false,
      updatedAt: now,
    }),
  ]);
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}
