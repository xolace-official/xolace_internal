import * as ImagePicker from "expo-image-picker";

export type PickedPhoto = { uri: string; type: string };

/** A photo from the phone, or null if none was chosen. `isSquare`: for a chat's own picture. */
export async function pickPhoto(
  from: "camera" | "library",
  { isSquare = false }: { isSquare?: boolean } = {}
): Promise<PickedPhoto | null> {
  if (from === "camera") {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) return null;
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: isSquare,
    aspect: isSquare ? [1, 1] : undefined,
    quality: 0.6,
  };
  const result =
    from === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const photo = result.canceled ? undefined : result.assets[0];
  return photo === undefined ? null : { uri: photo.uri, type: photo.mimeType ?? "image/jpeg" };
}
