import * as ImagePicker from "expo-image-picker";

import { photoType } from "@/lib/upload-file";

export const CAMERA_REFUSED =
  "Cadence can't use the camera. You can allow it in your phone's settings.";

export type PickedPhoto = { uri: string; type: string };

/** How many photos go at once. */
const MOST = 10;
export type SizedPhoto = PickedPhoto & { width: number; height: number };

const wants = (quality: number): ImagePicker.ImagePickerOptions => ({
  mediaTypes: ["images"],
  quality,
  // An iPhone's own format (HEIC) comes as a JPEG, which every phone can show.
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
});

async function mayUseCamera(onRefused: (why: string) => void): Promise<boolean> {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) onRefused(CAMERA_REFUSED);
  return granted;
}

/** Photos to send in a chat: one from the camera, or several from the phone. None: []. */
export async function pickPhotos(
  from: "camera" | "library",
  onRefused: (why: string) => void
): Promise<SizedPhoto[]> {
  if (from === "camera" && !(await mayUseCamera(onRefused))) return [];
  const { assets } =
    from === "camera"
      ? await ImagePicker.launchCameraAsync(wants(0.6))
      : await ImagePicker.launchImageLibraryAsync({
          ...wants(0.6),
          allowsMultipleSelection: true,
          selectionLimit: MOST,
          orderedSelection: true,
        });
  return (assets ?? [])
    .slice(0, MOST)
    .map(({ uri, width, height }) => ({ uri, type: photoType(uri), width, height }));
}

/** A photo from the phone, or null if none was chosen. `isSquare`: for a chat's own picture.
 * `onRefused` hears why, when the phone won't let Cadence use the camera. */
export async function pickPhoto(
  from: "camera" | "library",
  { isSquare = false, onRefused }: { isSquare?: boolean; onRefused: (why: string) => void }
): Promise<PickedPhoto | null> {
  if (from === "camera" && !(await mayUseCamera(onRefused))) return null;
  const options: ImagePicker.ImagePickerOptions = {
    ...wants(0.6),
    allowsEditing: isSquare,
    aspect: isSquare ? [1, 1] : undefined,
  };
  const result =
    from === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const photo = result.canceled ? undefined : result.assets[0];
  return photo === undefined ? null : { uri: photo.uri, type: photoType(photo.uri) };
}
