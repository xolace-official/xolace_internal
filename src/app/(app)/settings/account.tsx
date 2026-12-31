import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { View } from "react-native";

import {
  DeleteAccountSheet,
  DETAILS,
  DetailSheet,
  PasswordSheet,
  type Detail,
} from "@/components/settings/account-sheets";
import { AnswerRow } from "@/components/settings/answer-row";
import { SettingNote, SettingRow } from "@/components/settings/setting-row";
import { YourPicture } from "@/components/settings/your-picture";
import { DetailPage } from "@/components/ui/detail-page";
import { symbols } from "@/components/ui/sym";
import { useSignedInUser } from "@/lib/use-current-user";

/** Your account: your picture and each line about you. Tap one to change it; the email stays. */
export default function AccountScreen(): JSX.Element {
  const user = useSignedInUser();
  const router = useRouter();
  const [open, setOpen] = useState<Detail | "password" | "delete" | null>(null);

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
      <View style={{ paddingBottom: 14 }}>
        <YourPicture />
      </View>
      <View>
        {detail("name", true)}
        {detail("title")}
        {detail("about")}
        {user.needsEmailConfirm ? (
          <AnswerRow
            question="Email"
            answer={user.email}
            note="Not confirmed yet. Tap to confirm it's yours"
            onPress={() => router.push("/settings/confirm-email")}
          />
        ) : (
          <AnswerRow question="Email" answer={user.email} isLocked />
        )}
        <AnswerRow question="Password" answer="Change it" onPress={() => setOpen("password")} />
      </View>
      <SettingNote>Your email can&apos;t be changed: it&apos;s how you sign in.</SettingNote>

      <View style={{ marginTop: 26 }}>
        <SettingRow
          isFirst
          symbol={symbols.trash}
          title="Delete account"
          isDanger
          onPress={() => setOpen("delete")}
        />
      </View>

      {open === "delete" ? (
        <DeleteAccountSheet onClose={() => setOpen(null)} />
      ) : open === "password" ? (
        <PasswordSheet onClose={() => setOpen(null)} />
      ) : open !== null ? (
        <DetailSheet detail={open} value={user[open]} onClose={() => setOpen(null)} />
      ) : null}
    </DetailPage>
  );
}
