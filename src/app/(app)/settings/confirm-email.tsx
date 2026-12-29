import { useMutation } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import { EMAILED_CODE } from "@convex/lib/constants";

import { CodeField } from "@/components/auth/code-field";
import { useEmailLink } from "@/components/auth/use-email-link";
import { useIsOffline } from "@/components/offline-banner";
import { FormError } from "@/components/planning/form-error";
import { Page } from "@/components/ui/page";
import { LinkButton, PillButton } from "@/components/ui/pill-button";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser } from "@/lib/use-current-user";

/**
 * Confirming your email (from Account): send yourself a code, then type it in. The button in the
 * email opens this page and confirms straight away.
 */
export default function ConfirmEmailScreen(): JSX.Element {
  const user = useSignedInUser();
  const router = useRouter();
  const toast = useToast();
  const isOffline = useIsOffline();
  const send = useMutation(api.account.sendConfirmEmail);
  const confirm = useMutation(api.account.confirmEmail);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"send" | "confirm" | null>(null);
  const [isSent, setIsSent] = useState(false);

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/settings/account"));

  async function run(what: "send" | "confirm", work: () => Promise<void>) {
    if (busy !== null) return;
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setBusy(what);
    try {
      await work();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const check = (given: string) =>
    run("confirm", async () => {
      if (await confirm({ code: given })) {
        toast("Email confirmed");
        leave();
      } else {
        setError("That code doesn't work. Check it, or send yourself a new one.");
      }
    });
  const sendCode = () =>
    run("send", async () => {
      const result = await send({});
      if (result === "just_sent" && isSent) {
        setError("We just sent one. Give it a minute, then try again.");
        return;
      }
      setIsSent(true);
      setCode("");
      toast(result === "just_sent" ? "One is already on its way" : "Email sent");
    });

  useEmailLink((link) => {
    setCode(link.code);
    void check(link.code);
  });

  const isReady = code.length === 8;
  return (
    <Page
      isForm
      title="Confirm your email"
      subtitle={`${isSent ? "We sent a code to" : "We'll send a code to"} ${user.email}, so we know it's yours. Then you can reset your password by email.`}
      leading={{ kind: "back", onPress: leave }}
      footer={
        <View style={{ gap: 6 }}>
          {error !== null ? (
            <View style={{ paddingBottom: 6 }}>
              <FormError message={error} />
            </View>
          ) : null}
          {isSent || isReady ? (
            <>
              <PillButton
                label="Confirm"
                isDisabled={!isReady}
                isLoading={busy === "confirm"}
                onPress={() => void check(code)}
              />
              <LinkButton label="Send a new code" onPress={() => void sendCode()} />
            </>
          ) : (
            <PillButton
              label="Send the email"
              isLoading={busy === "send"}
              onPress={() => void sendCode()}
            />
          )}
        </View>
      }
    >
      <View style={{ paddingTop: 8 }}>
        <CodeField
          label="Code from the email"
          hint={`It works once, for ${EMAILED_CODE.hours} hours.`}
          value={code}
          onChange={setCode}
        />
      </View>
    </Page>
  );
}
