import { useAction } from "convex/react";
import { useState, type JSX } from "react";
import { Linking, View } from "react-native";

import { api } from "@convex/_generated/api";

import { PasswordSheet } from "@/components/settings/account-sheets";
import { SettingNote, SettingRow } from "@/components/settings/setting-row";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPage } from "@/components/ui/detail-page";
import { Section } from "@/components/ui/section";
import { symbols } from "@/components/ui/sym";
import { useToast } from "@/components/ui/toast";
import { useSignedInUser } from "@/lib/use-current-user";

/** Settings → Privacy and security: your password, your other phones, and who sees what. */
export default function PrivacyScreen(): JSX.Element {
  const signOutElsewhere = useAction(api.passwords.signOutElsewhere);
  const toast = useToast();
  const runsCadence = useSignedInUser().isSuperAdmin;
  const [open, setOpen] = useState<"password" | "others" | null>(null);
  return (
    <DetailPage canRefresh={false} title="Privacy and security">
      <View style={{ gap: 26 }}>
        <View>
          <SettingRow
            isFirst
            symbol={symbols.password}
            title="Change password"
            detail="You'll need your current one"
            onPress={() => setOpen("password")}
          />
          <SettingRow
            symbol={symbols.phone}
            title="Sign out other phones"
            detail="This one stays signed in"
            onPress={() => setOpen("others")}
          />
          <SettingRow
            symbol={symbols.camera}
            title="Phone permissions"
            detail="Camera, photos, notifications"
            onPress={() => void Linking.openSettings().catch(() => undefined)}
          />
        </View>
        <Section title="Who sees what">
          <View style={{ gap: 12 }}>
            {runsCadence ? (
              <SettingNote>
                You see every team, its people and their daily logs. A team sees what you change, as
                done by Cadence.
              </SettingNote>
            ) : (
              <>
                <SettingNote>
                  Your whole team sees your name, picture, email, tasks, talks and daily logs.
                </SettingNote>
                <SettingNote>
                  Whoever runs Cadence can see and manage your team&apos;s people, and read their
                  daily logs.
                </SettingNote>
                <SettingNote>
                  Only admins see invites, and when a password was changed or reset.
                </SettingNote>
              </>
            )}
            <SettingNote>Nobody can see your password, admins included.</SettingNote>
          </View>
        </Section>
      </View>
      {open === "password" ? (
        <PasswordSheet onClose={() => setOpen(null)} />
      ) : open === "others" ? (
        <ConfirmDialog
          action={{
            key: "others",
            label: "Sign out other phones",
            confirm: {
              title: "Sign out your other phones?",
              message:
                "Anywhere else you're signed in will need your email and password again. It can take up to an hour to reach them.",
              label: "Sign them out",
            },
            run: async () => {
              await signOutElsewhere();
              toast("Your other phones are signed out");
            },
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </DetailPage>
  );
}
