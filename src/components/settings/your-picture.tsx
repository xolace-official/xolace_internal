import { useRef, useState, type JSX } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { Avatar } from "@/components/people/avatar";
import { FormError } from "@/components/planning/form-error";
import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { useSignedInUser } from "@/lib/use-current-user";

import { PictureSheet, type PictureChoice } from "./picture-sheet";
import { useChangePicture } from "./use-change-picture";

const PICTURE = 116;

/** Your picture (or initials) with a camera on it: tap to take, choose or remove one. */
export function YourPicture(): JSX.Element {
  const user = useSignedInUser();
  const c = usePageColors();
  const picture = useChangePicture();
  const [isOpen, setIsOpen] = useState(false);
  const chosen = useRef<PictureChoice | null>(null);

  const close = () => {
    const choice = chosen.current;
    chosen.current = null;
    setIsOpen(false);
    if (choice === null) return;
    // The camera and photos are screens of the phone's own: let the card leave first.
    setTimeout(() => void (choice === "remove" ? picture.remove() : picture.pick(choice)), 60);
  };

  return (
    <View style={{ alignItems: "center", gap: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          user.picture === null ? "Your initials. Add a picture" : "Your picture. Change it"
        }
        accessibilityState={{ busy: picture.isBusy }}
        disabled={picture.isBusy}
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => ({ width: PICTURE, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar size={PICTURE} name={user.name} dim={picture.isBusy} />
        <View
          style={{
            position: "absolute",
            right: -10,
            bottom: -8,
            width: 44,
            height: 44,
            borderRadius: 22,
            borderWidth: 3,
            borderColor: c.page,
            backgroundColor: c.text,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {picture.isBusy ? (
            <ActivityIndicator size="small" color={c.page} />
          ) : (
            <Sym symbol={symbols.camera} size={18} color={c.page} />
          )}
        </View>
      </Pressable>
      <FormError message={picture.error} />
      {isOpen ? (
        <PictureSheet
          hasPicture={user.picture !== null}
          onChoose={(choice) => {
            chosen.current = choice;
          }}
          onClose={close}
        />
      ) : null}
    </View>
  );
}
