import { useMutation } from "convex/react";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import { longDate } from "@convex/lib/dates";

import { useIsOffline } from "@/components/offline-banner";
import { FormError } from "@/components/planning/form-error";
import { useSignOut } from "@/components/settings/use-sign-out";
import { MessagePage } from "@/components/teams/message-page";
import { PillButton } from "@/components/ui/pill-button";
import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useAnnounce } from "@/lib/use-announce";

/** Instead of the app, once someone deleted their account and until it's erased: keep it, or go. */
export function AccountLeaving({ deletesAt }: { deletesAt: number }): JSX.Element {
  const c = usePageColors();
  const keep = useMutation(api.accountDelete.cancel);
  const { signOut, isSigningOut, error: signOutError } = useSignOut();
  const toast = useToast();
  const isOffline = useIsOffline();
  const [isKeeping, setIsKeeping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAnnounce(error);

  async function handleKeep() {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsKeeping(true);
    try {
      await keep({});
      toast("Welcome back");
    } catch (e) {
      setError(getErrorMessage(e));
      setIsKeeping(false);
    }
  }

  return (
    <MessagePage
      art={
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 44,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.panel,
          }}
        >
          <Sym symbol={symbols.trash} size={36} color={c.text} />
        </View>
      }
      title="Your account is deleted"
      message={`Changed your mind? Sign in and keep it any time until the end of ${longDate(deletesAt)}. After that it's gone for good.`}
    >
      <FormError message={error ?? signOutError} />
      <PillButton label="Keep my account" isLoading={isKeeping} onPress={() => void handleKeep()} />
      <PillButton
        label="Log out"
        variant="secondary"
        isLoading={isSigningOut}
        onPress={() => void signOut()}
      />
    </MessagePage>
  );
}
