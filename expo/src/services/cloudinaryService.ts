import type { UploadedDocumentFile } from "../types/auth";

const CLOUDINARY_CLOUD_NAME =
  process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME ?? "";
const CLOUDINARY_UPLOAD_PRESET =
  process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET ?? "";

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  bytes: number;
  format: string;
}

/**
 * Uploads an ID image or ownership PDF directly to Cloudinary using an unsigned upload preset.
 * Files are grouped under `nyumba-direct/verifications/{userId}`.
 */
export async function uploadVerificationToCloudinary(
  file: UploadedDocumentFile,
  userId: string,
  slotLabel: "id_front" | "id_back" | "ownership_proof"
): Promise<CloudinaryUploadResult> {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
    throw new Error(
      "Cloudinary is not configured. Set EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME and EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET in your .env file."
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`;
  const formData = new FormData();

  formData.append("file", {
    uri: file.uri,
    name: file.fileName || `${slotLabel}.jpg`,
    type: file.mimeType || "image/jpeg",
  } as unknown as Blob);

  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", `nyumba-direct/verifications/${userId}`);
  formData.append("public_id", `${slotLabel}_${Date.now()}`);

  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();

  if (!response.ok || !data?.secure_url) {
    throw new Error(
      data?.error?.message || "Cloudinary upload failed. Please try again."
    );
  }

  return {
    secureUrl: data.secure_url,
    publicId: data.public_id,
    bytes: data.bytes ?? 0,
    format: data.format ?? "",
  };
}

/**
 * Uploads a compressed property listing photo to Cloudinary under `nyumba-direct/properties/{propertyId}`.
 */
export async function uploadPropertyPhotoToCloudinary(
  file: { uri: string; fileName: string; mimeType: string },
  propertyId: string,
  index: number
): Promise<CloudinaryUploadResult> {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
    throw new Error(
      "Cloudinary is not configured. Set EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME and EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET in your .env file."
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;
  const formData = new FormData();

  formData.append("file", {
    uri: file.uri,
    name: file.fileName || `photo_${index + 1}.jpg`,
    type: file.mimeType || "image/jpeg",
  } as unknown as Blob);

  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  formData.append("folder", `nyumba-direct/properties/${propertyId}`);
  formData.append("public_id", `photo_${index + 1}_${Date.now()}`);

  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();

  if (!response.ok || !data?.secure_url) {
    throw new Error(
      data?.error?.message || "Property photo upload failed. Please retry."
    );
  }

  return {
    secureUrl: data.secure_url,
    publicId: data.public_id,
    bytes: data.bytes ?? 0,
    format: data.format ?? "",
  };
}
