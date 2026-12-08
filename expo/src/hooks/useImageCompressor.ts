import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import type { PropertyPhotoDraft } from "../types/property";

const MAX_WIDTH_PX = 1280;
const JPEG_QUALITY = 0.75;

/**
 * Picks up to `maxRemaining` property photos and compresses them client-side
 * before uploading to Cloudinary to save mobile data on 3G/4G connections.
 */
export async function pickAndCompressPropertyPhotos(
  maxRemaining: number
): Promise<PropertyPhotoDraft[]> {
  if (maxRemaining <= 0) return [];

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(
      "Photo library permission is required to select property photos."
    );
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: true,
    selectionLimit: maxRemaining,
    quality: 1,
  });

  if (result.canceled || !result.assets?.length) {
    return [];
  }

  const compressedPhotos: PropertyPhotoDraft[] = [];

  for (let i = 0; i < result.assets.length; i++) {
    const asset = result.assets[i];
    const actions: ImageManipulator.Action[] =
      asset.width && asset.width > MAX_WIDTH_PX
        ? [{ resize: { width: MAX_WIDTH_PX } }]
        : [];

    const manipulated = await ImageManipulator.manipulateAsync(
      asset.uri,
      actions,
      {
        compress: JPEG_QUALITY,
        format: ImageManipulator.SaveFormat.JPEG,
      }
    );

    compressedPhotos.push({
      id: `draft_${Date.now()}_${i}`,
      uri: manipulated.uri,
      fileName: `property_${Date.now()}_${i + 1}.jpg`,
      mimeType: "image/jpeg",
      width: manipulated.width,
      height: manipulated.height,
      compressedBytes: asset.fileSize ? Math.round(asset.fileSize * 0.45) : undefined,
      uploadStatus: "ready",
    });
  }

  return compressedPhotos;
}
