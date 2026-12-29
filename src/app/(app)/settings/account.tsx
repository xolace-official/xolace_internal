import { useRef, useState, type JSX } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { FormError } from "@/components/planning/form-error";
import { Avatar } from "@/components/people/avatar";
import {
  DETAILS,
  DetailSheet,
  PasswordSheet,
  type Detail,
} from "@/components/settings/account-sheets";
import { AnswerRow } from "@/components/settings/answer-row";
import { PictureSheet, type PictureChoice } from "@/components/settings/picture-sheet";
import { SettingNote } from "@/components/settings/setting-row";
import { useChangePicture } from "@/components/settings/use-change-picture";
import { DetailPage } from "@/components/ui/detail-page";
import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { useSignedInUser } from "@/lib/use-current-user";

const PICTURE = 116;

/** Your account: your picture and each line about you. Tap one to change it; the email stays. */
export default function AccountScreen(): JSX.Element {
  const user = useSignedInUser();
  const c = usePageColors();
  const picture = useChangePicture();
  const [open, setOpen] = useState<Detail | "password" | "picture" | null>(null);
  const chosen = useRef<PictureChoice | null>(null);

  const closePicture = () => {
    const choice = chosen.current;
    chosen.current = null;
    setOpen(null);
    if (choice === null) return;
    // The camera and photos are screens of the phone's own: let the card leave first.
    setTimeout(() => void (choice === "remove" ? picture.remove() : picture.pick(choice)), 60);
  };

  const detail = (key: Detail, isFirst = false) => (
    <AnswerRow
      question={DETAILS[key].label}
      answer={user[key] === "" ? "Add a few words" : user[key]}
      isEmpty={user[key] === ""}
      isFirst={isFirst}
      onPress={() => setOpen(key)}
    />
  );

  return (
    <DetailPage title="Account">
      <View style={{ alignItems: "center", gap: 14, paddingBottom: 14 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            user.picture === null ? "Your initials. Add a picture" : "Your picture. Change it"
          }
          accessibilityState={{ busy: picture.isBusy }}
          disabled={picture.isBusy}
          onPress={() => setOpen("picture")}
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
      </View>
      <View>
        {detail("name", true)}
        {detail("title")}
        {detail("about")}
        <AnswerRow question="Email" answer={user.email} isLocked />
        <AnswerRow question="Password" answer="Change it" onPress={() => setOpen("password")} />
      </View>
      <SettingNote>Your email can&apos;t be changed: it&apos;s how you sign in.</SettingNote>

      {open === "picture" ? (
        <PictureSheet
          hasPicture={user.picture !== null}
          onChoose={(choice) => {
            chosen.current = choice;
          }}
          onClose={closePicture}
        />
      ) : open === "password" ? (
        <PasswordSheet onClose={() => setOpen(null)} />
      ) : open !== null ? (
        <DetailSheet detail={open} value={user[open]} onClose={() => setOpen(null)} />
      ) : null}
    </DetailPage>
  );
}
