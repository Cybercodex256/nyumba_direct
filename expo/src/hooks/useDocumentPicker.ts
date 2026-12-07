import * as ImagePicker from "expo-image-picker";
import type { DocumentUploadSlot } from "../screens/LandlordVerificationScreen";
import type { UploadedDocumentFile } from "../types/auth";

/**
 * Picks a compressed verification photo from the device gallery using expo-image-picker.
 * Returns null if the user cancels. Throws a clear message if permission is denied.
 */
export async function pickVerificationDocument(
  slot: DocumentUploadSlot
): Promise<UploadedDocumentFile | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Photo library permission is required to upload your ID and ownership proof."
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 0.8,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  const fallbackExt = asset.mimeType === "image/png" ? "png" : "jpg";

  return {
    uri: asset.uri,
    fileName: asset.fileName || `${slot}_${Date.now()}.${fallbackExt}`,
    mimeType: asset.mimeType || "image/jpeg",
    sizeBytes: asset.fileSize,
  };
}
