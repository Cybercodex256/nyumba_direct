import { signInWithCustomToken, signOut as firebaseSignOut } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { getFirebaseServices, isFirebaseConfigured } from "../config/firebase";
import type {
  ActiveRoleMode,
  LandlordVerificationPayload,
  LandlordVerificationRecord,
  UploadedDocumentFile,
  UserProfile,
} from "../types/sprint1";
import {
  isWithinUgandaBounds,
  type PropertyListing,
  type PropertyMediaItem,
  type PropertyPhotoDraft,
  type PropertyStatus,
  type PropertyWizardInput,
} from "../types/sprint2";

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

function requireOtpWorkerUrl(): string {
  if (!OTP_WORKER_BASE_URL) {
    throw new Error(
      "WhatsApp OTP worker URL is not configured. Set VITE_OTP_WORKER_URL in your environment."
    );
  }
  return OTP_WORKER_BASE_URL.replace(/\/+$/, "");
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

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const { auth } = getFirebaseServices();
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));

  if (rawMessage.toLowerCase().includes("missing or insufficient permissions")) {
    if (!auth.currentUser) {
      throw new Error(
        `Missing Firebase Auth session for ${operationType} on "${path}". Sign in via WhatsApp OTP first in Live Render + Firebase mode.`
      );
    }
    throw new Error(
      `Firestore permission denied (${operationType} on "${path}" as uid ${auth.currentUser.uid}). Publish the updated firestore.rules in your Firebase Console for project ${import.meta.env.VITE_FIREBASE_PROJECT_ID || "uganda-rentals-app"}.`
    );
  }

  throw error instanceof Error ? error : new Error(rawMessage);
}

function assertLiveAuthUid(expectedUid?: string): string {
  const { auth } = getFirebaseServices();
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    throw new Error(
      "Not signed in to Firebase Auth. Complete Phone Login + WhatsApp OTP in Live mode first."
    );
  }
  if (expectedUid && expectedUid !== currentUid) {
    throw new Error(
      `Session mismatch: signed in as ${currentUid}, not ${expectedUid}. Sign in via WhatsApp OTP to sync your Live profile.`
    );
  }
  return currentUid;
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

function normalizeUserProfile(
  uid: string,
  existing: Partial<UserProfile>,
  fallbackPhone = ""
): UserProfile {
  const now = new Date().toISOString();
  return {
    uid,
    phoneNumber: existing.phoneNumber ?? fallbackPhone,
    fullName: typeof existing.fullName === "string" ? existing.fullName : "",
    isTenant: existing.isTenant ?? true,
    isLandlord: existing.isLandlord ?? false,
    isAdmin: existing.isAdmin ?? false,
    isPhoneVerified: existing.isPhoneVerified ?? true,
    activeMode:
      existing.activeMode ?? (existing.isLandlord ? "landlord" : "tenant"),
    createdAt:
      typeof existing.createdAt === "string" ? existing.createdAt : now,
    updatedAt:
      typeof existing.updatedAt === "string" ? existing.updatedAt : now,
  };
}

export async function fetchLiveUserProfile(
  uid: string
): Promise<UserProfile | null> {
  const activeUid = assertLiveAuthUid(uid);
  const { db } = getFirebaseServices();
  try {
    const snap = await getDoc(doc(db, "users", activeUid));
    if (!snap.exists()) return null;
    return normalizeUserProfile(
      activeUid,
      snap.data() as Partial<UserProfile>
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${activeUid}`);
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
  const now = new Date().toISOString();

  let snapshot;
  try {
    snapshot = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (snapshot.exists()) {
    const existing = snapshot.data() as Partial<UserProfile>;
    const normalizedUpdate: Partial<UserProfile> = {
      isPhoneVerified: true,
      updatedAt: now,
    };
    if (!existing.activeMode) {
      normalizedUpdate.activeMode = existing.isLandlord ? "landlord" : "tenant";
    }
    if (typeof existing.fullName !== "string") {
      normalizedUpdate.fullName = "";
    }
    try {
      await updateDoc(userRef, normalizedUpdate);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
    return normalizeUserProfile(
      uid,
      { ...existing, ...normalizedUpdate },
      phoneNumber
    );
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

  try {
    await setDoc(userRef, newProfile);
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }
}

export async function updateLiveRoleMode(
  uid: string,
  activeMode: ActiveRoleMode
): Promise<void> {
  const activeUid = assertLiveAuthUid(uid);
  const { db } = getFirebaseServices();
  try {
    await updateDoc(doc(db, "users", activeUid), {
      activeMode,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${activeUid}`);
  }
}

export async function updateLiveFullName(
  uid: string,
  fullName: string
): Promise<void> {
  const activeUid = assertLiveAuthUid(uid);
  const { db } = getFirebaseServices();
  try {
    await updateDoc(doc(db, "users", activeUid), {
      fullName,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${activeUid}`);
  }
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
  const activeUid = assertLiveAuthUid(payload.userId);
  const { db } = getFirebaseServices();
  const uploads = await Promise.all([
    uploadToCloudinaryWeb(payload.idFront, activeUid, "id_front"),
    payload.idBack
      ? uploadToCloudinaryWeb(payload.idBack, activeUid, "id_back")
      : Promise.resolve(null),
    uploadToCloudinaryWeb(payload.ownershipProof, activeUid, "ownership_proof"),
  ]);

  const valid = uploads.filter(
    (u): u is NonNullable<typeof u> => u !== null
  );
  const now = new Date().toISOString();

  const docData = {
    userId: activeUid,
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

  try {
    const docRef = await addDoc(collection(db, "landlordVerifications"), docData);
    return { id: docRef.id, ...docData };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "landlordVerifications");
  }
}

export async function fetchLiveUserVerifications(
  userId: string
): Promise<LandlordVerificationRecord[]> {
  const activeUid = assertLiveAuthUid(userId);
  const { db } = getFirebaseServices();
  try {
    const q = query(
      collection(db, "landlordVerifications"),
      where("userId", "==", activeUid),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LandlordVerificationRecord, "id">),
      }))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `landlordVerifications?userId=${activeUid}`
    );
  }
}

export async function fetchLiveVerifications(): Promise<
  LandlordVerificationRecord[]
> {
  assertLiveAuthUid();
  const { db } = getFirebaseServices();
  try {
    const q = query(
      collection(db, "landlordVerifications"),
      orderBy("submittedAt", "desc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LandlordVerificationRecord, "id">),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "landlordVerifications");
  }
}

export async function approveLiveVerification(
  verificationId: string,
  userId: string
): Promise<void> {
  assertLiveAuthUid();
  const { db } = getFirebaseServices();
  const now = new Date().toISOString();
  try {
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
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `landlordVerifications/${verificationId}`
    );
  }
}

export async function rejectLiveVerification(
  verificationId: string,
  userId: string,
  reason: string
): Promise<void> {
  assertLiveAuthUid();
  const { db } = getFirebaseServices();
  const now = new Date().toISOString();
  try {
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
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `landlordVerifications/${verificationId}`
    );
  }
}

export async function signOutLiveUser(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const { auth } = getFirebaseServices();
  await firebaseSignOut(auth);
}

// ============================================================================
// Sprint 2: Client-Side Compression + Cloudinary + Firestore Properties CRUD
// ============================================================================

const MAX_PHOTO_WIDTH = 1280;
const PHOTO_JPEG_QUALITY = 0.75;

export async function compressImageOnCanvasWeb(
  file: File,
  index = 0
): Promise<PropertyPhotoDraft> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to read image ${file.name}`));
      el.src = objectUrl;
    });

    const scale =
      img.naturalWidth > MAX_PHOTO_WIDTH
        ? MAX_PHOTO_WIDTH / img.naturalWidth
        : 1;
    const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas image compression is unavailable.");
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("JPEG compression failed."))),
        "image/jpeg",
        PHOTO_JPEG_QUALITY
      );
    });

    const compressedFile = new File(
      [blob],
      file.name.replace(/\.[^.]+$/, "") + ".jpg",
      { type: "image/jpeg" }
    );
    const previewUri = URL.createObjectURL(compressedFile);

    return {
      id: `draft_${Date.now()}_${index}`,
      uri: previewUri,
      fileName: compressedFile.name,
      mimeType: "image/jpeg",
      width: targetWidth,
      height: targetHeight,
      originalBytes: file.size,
      compressedBytes: compressedFile.size,
      rawFile: compressedFile,
      uploadStatus: "ready",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadLivePropertyPhotoToCloudinary(
  photo: PropertyPhotoDraft,
  propertyId: string,
  index: number
): Promise<PropertyMediaItem> {
  if (photo.uploadStatus === "uploaded" && photo.cloudinaryUrl) {
    return {
      url: photo.cloudinaryUrl,
      publicId: photo.cloudinaryPublicId || `photo_${index + 1}`,
      width: photo.width,
      height: photo.height,
    };
  }

  if (!isCloudinaryConfigured()) {
    throw new Error(
      "Cloudinary is not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET."
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;
  const formData = new FormData();

  if (photo.rawFile) {
    formData.append("file", photo.rawFile);
  } else {
    const blob = await fetch(photo.uri).then((r) => r.blob());
    formData.append("file", blob, photo.fileName || `photo_${index + 1}.jpg`);
  }

  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", `nyumba-direct/properties/${propertyId}`);
  formData.append("public_id", `photo_${index + 1}_${Date.now()}`);

  const res = await fetch(endpoint, { method: "POST", body: formData });
  const data = await res.json();

  if (!res.ok || !data?.secure_url) {
    throw new Error(
      data?.error?.message || "Property photo upload failed. Please retry."
    );
  }

  return {
    url: data.secure_url,
    publicId: data.public_id,
    width: photo.width ?? data.width,
    height: photo.height ?? data.height,
  };
}

export async function fetchLiveLandlordProperties(
  landlordId: string
): Promise<PropertyListing[]> {
  const activeUid = assertLiveAuthUid(landlordId);
  const { db } = getFirebaseServices();
  try {
    const q = query(
      collection(db, "properties"),
      where("landlordId", "==", activeUid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PropertyListing, "id">),
      }))
      .filter((item) => !item.isDeleted)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "properties");
  }
}

export interface LiveActivePropertiesPage {
  items: PropertyListing[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
  usedFallbackIndex: boolean;
}

export async function fetchLiveActivePropertiesPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<LiveActivePropertiesPage> {
  const pageSize = Math.max(1, options?.pageSize ?? 4);
  const cursor = options?.cursor ?? null;
  const { db } = getFirebaseServices();

  const runPagedQuery = async (withUpdatedAtOrder: boolean) => {
    const constraints = withUpdatedAtOrder
      ? [
          where("status", "==", "active"),
          where("isDeleted", "==", false),
          orderBy("updatedAt", "desc"),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(pageSize + 1),
        ]
      : [
          where("status", "==", "active"),
          where("isDeleted", "==", false),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(pageSize + 1),
        ];

    const snap = await getDocs(query(collection(db, "properties"), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items = pageDocs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PropertyListing, "id">),
      }))
      .filter((item) => item.status === "active" && item.isDeleted === false);

    return {
      items,
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
      usedFallbackIndex: !withUpdatedAtOrder,
    };
  };

  try {
    return await runPagedQuery(true);
  } catch (error) {
    const code =
      typeof error === "object" && error && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    const msg = error instanceof Error ? error.message : String(error);
    if (
      code.includes("failed-precondition") ||
      msg.toLowerCase().includes("index")
    ) {
      try {
        return await runPagedQuery(false);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, "properties");
      }
    }
    handleFirestoreError(error, OperationType.LIST, "properties");
  }
}

export async function createLivePropertyListing(
  landlordId: string,
  isLandlordVerified: boolean,
  input: PropertyWizardInput
): Promise<PropertyListing> {
  const activeUid = assertLiveAuthUid(landlordId);
  if (!isLandlordVerified) {
    throw new Error("Only verified landlords can publish property listings.");
  }
  if (input.media.length < 3) {
    throw new Error("At least 3 compressed photos are required before publishing.");
  }
  if (input.priceUgx <= 0) {
    throw new Error("Enter a valid positive UGX rent amount.");
  }
  if (!isWithinUgandaBounds(input.location.latitude, input.location.longitude)) {
    throw new Error("Selected map pin must fall within Uganda boundaries.");
  }

  const { db } = getFirebaseServices();
  const now = new Date().toISOString();
  const docData: Omit<PropertyListing, "id"> = {
    landlordId: activeUid,
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    priceUgx: Math.round(input.priceUgx),
    billingCycle: input.billingCycle,
    utilities: input.utilities,
    securityFeatures: input.securityFeatures,
    location: input.location,
    media: input.media,
    status: "active",
    isDeleted: false,
    reportCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const docRef = await addDoc(collection(db, "properties"), docData);
    return { id: docRef.id, ...docData };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "properties");
  }
}

async function assertLivePropertyOwnership(
  propertyId: string,
  currentUserId: string,
  isAdmin = false
): Promise<void> {
  const activeUid = assertLiveAuthUid(currentUserId);
  const { db } = getFirebaseServices();
  try {
    const snap = await getDoc(doc(db, "properties", propertyId));
    if (!snap.exists()) {
      throw new Error("Property listing not found.");
    }
    const data = snap.data() as PropertyListing;
    if (data.landlordId !== activeUid && !isAdmin) {
      throw new Error("Permission denied: you do not own this property listing.");
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes("not found") ||
        error.message.includes("Permission denied"))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `properties/${propertyId}`);
  }
}

export async function updateLivePropertyListing(
  propertyId: string,
  currentUserId: string,
  input: PropertyWizardInput,
  isAdmin = false
): Promise<void> {
  await assertLivePropertyOwnership(propertyId, currentUserId, isAdmin);
  if (input.media.length < 3) {
    throw new Error("At least 3 compressed photos are required.");
  }

  const { db } = getFirebaseServices();
  try {
    await updateDoc(doc(db, "properties", propertyId), {
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category,
      priceUgx: Math.round(input.priceUgx),
      billingCycle: input.billingCycle,
      utilities: input.utilities,
      securityFeatures: input.securityFeatures,
      location: input.location,
      media: input.media,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `properties/${propertyId}`);
  }
}

export async function toggleLivePropertyLifecycleStatus(
  propertyId: string,
  currentUserId: string,
  nextStatus: Extract<PropertyStatus, "active" | "rented">,
  isAdmin = false
): Promise<void> {
  await assertLivePropertyOwnership(propertyId, currentUserId, isAdmin);
  const { db } = getFirebaseServices();
  try {
    await updateDoc(doc(db, "properties", propertyId), {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `properties/${propertyId}`);
  }
}

export async function softDeleteLivePropertyListing(
  propertyId: string,
  currentUserId: string,
  isAdmin = false
): Promise<void> {
  await assertLivePropertyOwnership(propertyId, currentUserId, isAdmin);
  const { db } = getFirebaseServices();
  try {
    await updateDoc(doc(db, "properties", propertyId), {
      isDeleted: true,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `properties/${propertyId}`);
  }
}
