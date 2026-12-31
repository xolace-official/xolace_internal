import * as DocumentPicker from "expo-document-picker";

import { CHAT_LIMITS } from "@convex/lib/constants";

export type PickedFile = { uri: string; name: string; type: string; bytes: number | null };

/** A file from the phone, or null if none was chosen. `onRefused` hears why one can't go. */
export async function pickFile(onRefused: (why: string) => void): Promise<PickedFile | null> {
  const { assets } = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  const file = assets?.[0];
  if (file === undefined) return null;
  const { uri, name, mimeType, size } = file;
  if (size !== undefined && size > CHAT_LIMITS.fileMegabytes * 1024 * 1024) {
    onRefused(`That file is too big. The most is ${CHAT_LIMITS.fileMegabytes} MB.`);
    return null;
  }
  if (size === 0) {
    onRefused("That file is empty.");
    return null;
  }
  return { uri, name, type: mimeType ?? "application/octet-stream", bytes: size ?? null };
}
