import { useRef, useState, type JSX, type ReactNode } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { Avatar } from "@/components/people/avatar";
import { FormError } from "@/components/planning/form-error";
import { TeamLogo } from "@/components/teams/team-logo";
import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { useSignedInUser } from "@/lib/use-current-user";

import { PictureSheet } from "./picture-sheet";
import {
  useTeamLogo,
  useYourPicture,
  type ChangePhoto,
  type PhotoChoice,
} from "./use-change-photo";

const PHOTO = 116;

/** Your picture (or initials) with a camera on it: tap to take, choose or remove one. */
export function YourPicture(): JSX.Element {
  const user = useSignedInUser();
  const photo = useYourPicture();
  return (
    <PhotoButton
      title="Your picture"
      label={user.picture === null ? "Your initials. Add a picture" : "Your picture. Change it"}
      hasPhoto={user.picture !== null}
      photo={photo}
    >
      <Avatar size={PHOTO} name={user.name} dim={photo.isBusy} />
    </PhotoButton>
  );
}

/** The same for your team's logo. Only its head can change it. */
export function YourLogo({ name, logo }: { name: string; logo: string | null }): JSX.Element {
  const photo = useTeamLogo();
  return (
    <PhotoButton
      title="Your team's logo"
      label={logo === null ? "The team's initials. Add a logo" : "The team's logo. Change it"}
      hasPhoto={logo !== null}
      photo={photo}
    >
      <TeamLogo size={PHOTO} name={name} logo={logo} dim={photo.isBusy} />
    </PhotoButton>
  );
}

function PhotoButton({
  title,
  label,
  hasPhoto,
  photo,
  children,
}: {
  /** The sheet's title. */
  title: string;
  /** For screen readers. */
  label: string;
  hasPhoto: boolean;
  photo: ChangePhoto;
  children: ReactNode;
}): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const chosen = useRef<PhotoChoice | null>(null);

  const close = () => {
    const choice = chosen.current;
    chosen.current = null;
    setIsOpen(false);
    if (choice === null) return;
    // The camera and photos are screens of the phone's own: let the card leave first.
    setTimeout(() => void photo.change(choice), 60);
  };

  return (
    <View style={{ alignItems: "center", gap: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: photo.isBusy }}
        disabled={photo.isBusy}
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => ({ width: PHOTO, opacity: pressed ? 0.7 : 1 })}
      >
        {children}
        <CameraBadge isBusy={photo.isBusy} />
      </Pressable>
      <FormError message={photo.error} />
      {isOpen ? (
        <PictureSheet
          title={title}
          hasPicture={hasPhoto}
          onChoose={(choice) => {
            chosen.current = choice;
          }}
          onClose={close}
        />
      ) : null}
    </View>
  );
}

/** The round camera on the bottom right of a picture you can change. */
export function CameraBadge({ isBusy = false }: { isBusy?: boolean }): JSX.Element {
  const c = usePageColors();
  return (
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
      {isBusy ? (
        <ActivityIndicator size="small" color={c.page} />
      ) : (
        <Sym symbol={symbols.camera} size={18} color={c.page} />
      )}
    </View>
  );
}
