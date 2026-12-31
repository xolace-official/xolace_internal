import { useState, type JSX } from "react";
import { Text } from "react-native";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ListRow, RowIcon } from "@/components/ui/list-row";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import { addAccount, MAX_ACCOUNTS, useOtherAccounts } from "@/lib/accounts";

import { useSignOut } from "./use-sign-out";

/** Signing in to another account as well, and Log out, which asks first. */
export function LogOutRow(): JSX.Element {
  const c = usePageColors();
  const { signOut, isSigningOut, error } = useSignOut();
  const [isLeaving, setIsLeaving] = useState(false);
  const others = useOtherAccounts();
  return (
    <>
      {others.length + 1 < MAX_ACCOUNTS ? (
        <ListRow
          leading={<RowIcon symbol={symbols.addAccount} />}
          leadingWidth={28}
          accessibilityLabel="Add account"
          accessibilityHint="Sign in to another account. You stay signed in to this one."
          isFirst
          minHeight={58}
          onPress={addAccount}
        >
          <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, color: c.text }}>
            Add account
          </Text>
        </ListRow>
      ) : null}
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
              message:
                others[0] === undefined
                  ? "You'll need your email and password to come back."
                  : `You'll need your email and password to come back. You stay signed in to your other account.`,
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
