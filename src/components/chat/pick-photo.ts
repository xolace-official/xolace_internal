import * as ImagePicker from "expo-image-picker";

import { photoType } from "@/lib/upload-file";

export const CAMERA_REFUSED =
  "Cadence can't use the camera. You can allow it in your phone's settings.";

export type PickedPhoto = { uri: string; type: string };

/** A photo from the phone, or null if none was chosen. `isSquare`: for a chat's own picture.
 * `onRefused` hears why, when the phone won't let Cadence use the camera. */
export async function pickPhoto(
  from: "camera" | "library",
  { isSquare = false, onRefused }: { isSquare?: boolean; onRefused: (why: string) => void }
): Promise<PickedPhoto | null> {
  if (from === "camera") {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      onRefused(CAMERA_REFUSED);
      return null;
    }
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: isSquare,
    aspect: isSquare ? [1, 1] : undefined,
    quality: 0.6,
    // An iPhone's own format (HEIC) comes as a JPEG, which every phone can show.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  const result =
    from === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const photo = result.canceled ? undefined : result.assets[0];
  return photo === undefined ? null : { uri: photo.uri, type: photoType(photo.uri) };
}
