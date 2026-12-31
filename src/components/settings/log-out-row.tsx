import { useState, type JSX } from "react";
import { Text } from "react-native";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ListRow, RowIcon } from "@/components/ui/list-row";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import { useSignOut } from "./use-sign-out";

/** Log out, which asks first. */
export function LogOutRow(): JSX.Element {
  const c = usePageColors();
  const { signOut, isSigningOut, error } = useSignOut();
  const [isLeaving, setIsLeaving] = useState(false);
  return (
    <>
      <ListRow
        leading={<RowIcon symbol={symbols.signOut} isDanger />}
        leadingWidth={28}
        accessibilityLabel="Log out"
        isFirst
        minHeight={58}
        onPress={() => setIsLeaving(true)}
      >
        <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, color: c.danger }}>
          {isSigningOut ? "Logging out…" : "Log out"}
        </Text>
      </ListRow>
      {error !== null ? (
        <Text
          accessibilityRole="alert"
          style={{ fontFamily: fonts.medium, fontSize: 14, color: c.danger }}
        >
          {error}
        </Text>
      ) : null}
      {isLeaving ? (
        <ConfirmDialog
          action={{
            key: "log-out",
            label: "Log out",
            destructive: true,
            confirm: {
              title: "Log out?",
              message: "You'll need your email and password to come back.",
              label: "Log out",
            },
            // Signing out swaps the whole app, so it waits until this has closed.
            run: () => Promise.resolve(),
          }}
          onClose={(isDone) => {
            setIsLeaving(false);
            if (isDone) void signOut();
          }}
        />
      ) : null}
    </>
  );
}
