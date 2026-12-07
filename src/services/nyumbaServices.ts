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
} from "firebase/firestore";
import { getFirebaseServices, isFirebaseConfigured } from "../config/firebase";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  UploadedDocumentFile,
  UserProfile,
} from "../types/sprint1";

export const OTP_WORKER_BASE_URL =
  import.meta.env.VITE_OTP_WORKER_URL ?? "";

const OTP_REQUEST_PATH =
  import.meta.env.VITE_OTP_REQUEST_PATH ?? "/request-otp";
const OTP_VERIFY_PATH =
  import.meta.env.VITE_OTP_VERIFY_PATH ?? "/verify-otp";

const CLOUDINARY_CLOUD_NAME =
  import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? "";
const CLOUDINARY_UPLOAD_PRESET =
  import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? "";

export function isOtpWorkerConfigured(): boolean {
  return Boolean(OTP_WORKER_BASE_URL);
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    CLOUDINARY_CLOUD_NAME &&
      CLOUDINARY_CLOUD_NAME !== "YOUR_CLOUDINARY_CLOUD_NAME" &&
      CLOUDINARY_UPLOAD_PRESET &&
      CLOUDINARY_UPLOAD_PRESET !== "YOUR_UNSIGNED_UPLOAD_PRESET"
  );
}

export { isFirebaseConfigured };

function requireOtpWorkerUrl(): string {
  if (!OTP_WORKER_BASE_URL) {
    throw new Error(
      "OTP worker URL is not configured. Set VITE_OTP_WORKER_URL in your environment."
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

export async function requestLiveWhatsAppOtp(phoneNumber: string): Promise<void> {
  const baseUrl = requireOtpWorkerUrl();
  const response = await fetch(`${baseUrl}${OTP_REQUEST_PATH}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: phoneNumber }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      extractApiError(data, `OTP request failed (${response.status}).`)
    );
  }
}

export async function verifyLiveWhatsAppOtp(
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

  const { auth, db } = getFirebaseServices();
  const credential = await signInWithCustomToken(auth, customToken);
  const uid = credential.user.uid;
  const userRef = doc(db, "users", uid);
  const snapshot = await getDoc(userRef);
  const now = new Date().toISOString();

  if (snapshot.exists()) {
    const existing = snapshot.data() as UserProfile;
    await updateDoc(userRef, { isPhoneVerified: true, updatedAt: now });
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

export async function updateLiveRoleMode(
  uid: string,
  activeMode: ActiveRoleMode
): Promise<void> {
  const { db } = getFirebaseServices();
  await updateDoc(doc(db, "users", uid), {
    activeMode,
    updatedAt: new Date().toISOString(),
  });
}

export async function updateLiveFullName(
  uid: string,
  fullName: string
): Promise<void> {
  const { db } = getFirebaseServices();
  await updateDoc(doc(db, "users", uid), {
    fullName,
    updatedAt: new Date().toISOString(),
  });
}

async function uploadToCloudinaryWeb(
  file: UploadedDocumentFile,
  userId: string,
  slotLabel: string
): Promise<{ secureUrl: string; publicId: string }> {
  if (!isCloudinaryConfigured()) {
    throw new Error(
      "Cloudinary is not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in your environment."
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`;
  const formData = new FormData();

  if (file.rawFile) {
    formData.append("file", file.rawFile);
  } else {
    const blob = await fetch(file.uri).then((r) => r.blob());
    formData.append("file", blob, file.fileName);
  }

  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", `nyumba-direct/verifications/${userId}`);
  formData.append("public_id", `${slotLabel}_${Date.now()}`);

  const res = await fetch(endpoint, { method: "POST", body: formData });
  const data = await res.json();

  if (!res.ok || !data?.secure_url) {
    throw new Error(data?.error?.message || "Cloudinary upload failed.");
  }

  return { secureUrl: data.secure_url, publicId: data.public_id };
}

export async function submitLiveVerification(
  payload: LandlordVerificationPayload,
  applicantName: string,
  applicantPhone: string
): Promise<LandlordVerificationRecord> {
  const { db } = getFirebaseServices();
  const uploads = await Promise.all([
    uploadToCloudinaryWeb(payload.idFront, payload.userId, "id_front"),
    payload.idBack
      ? uploadToCloudinaryWeb(payload.idBack, payload.userId, "id_back")
      : Promise.resolve(null),
    uploadToCloudinaryWeb(
      payload.ownershipProof,
      payload.userId,
      "ownership_proof"
    ),
  ]);

  const valid = uploads.filter(
    (u): u is NonNullable<typeof u> => u !== null
  );
  const now = new Date().toISOString();

  const docData = {
    userId: payload.userId,
    applicantName,
    applicantPhone,
    documentType: payload.documentType,
    documentNumber: payload.documentNumber,
    documentUrls: valid.map((u) => u.secureUrl),
    cloudinaryPublicIds: valid.map((u) => u.publicId),
    status: "pending" as const,
    rejectionReason: null,
    submittedAt: now,
    reviewedAt: null,
  };

  const docRef = await addDoc(collection(db, "landlordVerifications"), docData);
  return { id: docRef.id, ...docData };
}

export async function fetchLiveVerifications(): Promise<
  LandlordVerificationRecord[]
> {
  const { db } = getFirebaseServices();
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

export async function approveLiveVerification(
  verificationId: string,
  userId: string
): Promise<void> {
  const { db } = getFirebaseServices();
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

export async function rejectLiveVerification(
  verificationId: string,
  userId: string,
  reason: string
): Promise<void> {
  const { db } = getFirebaseServices();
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

export async function signOutLiveUser(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const { auth } = getFirebaseServices();
  await firebaseSignOut(auth);
}
