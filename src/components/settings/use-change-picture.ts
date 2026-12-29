import { useMutation } from "convex/react";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { PICTURE_LIMITS } from "@convex/lib/constants";

import { useIsOffline } from "@/components/offline-banner";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { uploadFile } from "@/lib/upload-file";

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true, // the phone's own "move and scale", to a square
  aspect: [1, 1],
  quality: 0.5,
};

/** Changing your own picture: take one, choose one from the phone, or go back to initials. */
export function useChangePicture(): {
  pick: (from: "camera" | "library") => Promise<void>;
  remove: () => Promise<void>;
  isBusy: boolean;
  error: string | null;
} {
  const uploadUrl = useMutation(api.account.pictureUploadUrl);
  const setPicture = useMutation(api.account.setPicture);
  const removePicture = useMutation(api.account.removePicture);
  const isOffline = useIsOffline();
  const toast = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<string | null>) {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    try {
      const done = await work();
      if (done !== null) toast(done);
    } catch (e) {
      setError(getErrorMessage(e, "That didn't work. Try again."));
    } finally {
      setIsBusy(false);
    }
  }

  return {
    pick: (from) =>
      run(async () => {
        if (from === "camera") {
          const { granted } = await ImagePicker.requestCameraPermissionsAsync();
          if (!granted) {
            setError("Cadence can't use the camera. You can allow it in your phone's settings.");
            return null;
          }
        }
        const result =
          from === "camera"
            ? await ImagePicker.launchCameraAsync({
                ...OPTIONS,
                cameraType: ImagePicker.CameraType.front,
              })
            : await ImagePicker.launchImageLibraryAsync(OPTIONS);
        if (result.canceled || result.assets.length === 0) return null;
        const photo = result.assets[0];
        if (photo.fileSize !== undefined && photo.fileSize > PICTURE_LIMITS.bytes) {
          setError("That picture is too big. Choose a smaller one.");
          return null;
        }
        setIsBusy(true);
        const answer = await uploadFile(
          await uploadUrl(),
          photo.uri,
          photo.mimeType ?? "image/jpeg"
        );
        const { storageId } = JSON.parse(answer) as { storageId: Id<"_storage"> };
        await setPicture({ storageId });
        return "Picture changed";
      }),
    remove: () =>
      run(async () => {
        setIsBusy(true);
        await removePicture();
        return "Picture removed";
      }),
    isBusy,
    error,
  };
}
