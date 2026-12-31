import { useMutation } from "convex/react";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { PICTURE_LIMITS } from "@convex/lib/constants";

import { CAMERA_REFUSED } from "@/components/chat/pick-photo";
import { useIsOffline } from "@/components/offline-banner";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { photoType, uploadFile } from "@/lib/upload-file";

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true, // the phone's own "move and scale", to a square
  aspect: [1, 1],
  quality: 0.5,
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

export type PhotoChoice = "camera" | "library" | "remove";
export type ChangePhoto = {
  change: (choice: PhotoChoice) => Promise<void>;
  isBusy: boolean;
  error: string | null;
};

/**
 * Choosing a square photo: take one, pick one from the phone, or take it away. `what` is what the
 * toast calls it; the three functions say where it goes.
 */
function useChangePhoto(
  what: string,
  to: {
    uploadUrl: () => Promise<string>;
    save: (storageId: Id<"_storage">) => Promise<unknown>;
    remove: () => Promise<unknown>;
    camera: ImagePicker.CameraType;
  }
): ChangePhoto {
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

  const pick = (from: "camera" | "library") =>
    run(async () => {
      if (from === "camera") {
        const { granted } = await ImagePicker.requestCameraPermissionsAsync();
        if (!granted) {
          setError(CAMERA_REFUSED);
          return null;
        }
      }
      const result =
        from === "camera"
          ? await ImagePicker.launchCameraAsync({
              ...OPTIONS,
              cameraType: to.camera,
            })
          : await ImagePicker.launchImageLibraryAsync(OPTIONS);
      if (result.canceled || result.assets.length === 0) return null;
      const photo = result.assets[0];
      if (photo.fileSize !== undefined && photo.fileSize > PICTURE_LIMITS.bytes) {
        setError("That picture is too big. Choose a smaller one.");
        return null;
      }
      setIsBusy(true);
      const answer = await uploadFile(await to.uploadUrl(), photo.uri, photoType(photo.uri));
      const { storageId } = JSON.parse(answer) as { storageId: Id<"_storage"> };
      await to.save(storageId);
      return `${what} changed`;
    });
  const remove = () =>
    run(async () => {
      setIsBusy(true);
      await to.remove();
      return `${what} removed`;
    });
  return {
    change: (choice) => (choice === "remove" ? remove() : pick(choice)),
    isBusy,
    error,
  };
}

/** Your own picture. */
export function useYourPicture(): ChangePhoto {
  const uploadUrl = useMutation(api.account.pictureUploadUrl);
  const setPicture = useMutation(api.account.setPicture);
  const removePicture = useMutation(api.account.removePicture);
  return useChangePhoto("Picture", {
    uploadUrl: () => uploadUrl(),
    save: (storageId) => setPicture({ storageId }),
    remove: () => removePicture(),
    camera: ImagePicker.CameraType.front,
  });
}

/** Your team's logo (its head only). */
export function useTeamLogo(): ChangePhoto {
  const uploadUrl = useMutation(api.myTeam.logoUploadUrl);
  const setLogo = useMutation(api.myTeam.setLogo);
  return useChangePhoto("Logo", {
    uploadUrl: () => uploadUrl(),
    save: (storageId) => setLogo({ storageId }),
    remove: () => setLogo({ storageId: null }),
    camera: ImagePicker.CameraType.back,
  });
}
