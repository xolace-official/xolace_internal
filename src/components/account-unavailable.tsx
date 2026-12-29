import type { JSX } from "react";
import { Text } from "react-native";

import { FormError } from "@/components/planning/form-error";
import { Screen } from "@/components/screen";
import { useSignOut } from "@/components/settings/use-sign-out";
import { PillButton } from "@/components/ui/pill-button";
import { fonts, usePageColors } from "@/components/ui/theme";
import type { CurrentUser } from "@/lib/use-current-user";

/**
 * Shown when a signed-in session no longer maps to an active user: the account was
 * deactivated (the server already rejects all its requests) or the user record is gone.
 */
export function AccountUnavailable({ user }: { user: CurrentUser | null }): JSX.Element {
  const { signOut, isSigningOut, error } = useSignOut();
  const c = usePageColors();
  return (
    <Screen title="You can't get in right now">
      <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: c.muted }}>
        {user === null
          ? "We couldn't find your account. Log out and sign in again, or ask an admin for help."
          : "Your account is switched off. Ask an admin to switch it back on."}
      </Text>
      <FormError message={error} />
      <PillButton label="Log out" isLoading={isSigningOut} onPress={() => void signOut()} />
    </Screen>
  );
}
