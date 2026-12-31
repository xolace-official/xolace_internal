import { useAuthActions } from "@convex-dev/auth/react";
import { useAction, useMutation } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";

import { api } from "@convex/_generated/api";
import { MIN_PASSWORD_LENGTH, RESET_CODE } from "@convex/lib/constants";

import { EMAIL_PROBLEM, looksLikeEmail, useAuthDraft } from "@/components/auth/auth-draft";
import { AuthFormScreen } from "@/components/auth/auth-form-screen";
import { CodeField } from "@/components/auth/code-field";
import { EmailField } from "@/components/auth/email-field";
import { useEmailLink } from "@/components/auth/use-email-link";
import { useIsOffline } from "@/components/offline-banner";
import { PasswordField } from "@/components/planning/password-field";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";

// The same words whether or not the email has an account.
const SUBTITLES = {
  no: "Get a code by email, or ask an admin for one.",
  sent: "If you've confirmed that email, a code is on its way. Nothing after a few minutes? Ask an admin.",
  off: "Ask an admin for a reset code. They make it from your page in People.",
} as const;

/**
 * Forgot password? (from Sign in): the email, a one-time reset code and a new password. The code
 * comes by email (the button in it fills it in here) or from an admin (People → your page → Reset
 * password). The code sets the password and signs you out
 * everywhere (convex/passwords.ts); this screen then signs you in with the new one.
 */
export default function ResetPasswordScreen(): JSX.Element {
  const requestReset = useMutation(api.passwords.requestReset);
  const resetWithCode = useAction(api.passwords.resetWithCode);
  const { signIn } = useAuthActions();
  const router = useRouter();
  const isOffline = useIsOffline();
  const { email, change } = useAuthDraft();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEmailing, setIsEmailing] = useState(false);
  // The reset worked but signing straight in didn't: the code is used up, so send them to Sign in.
  const [changed, setChanged] = useState(false);
  const [emailed, setEmailed] = useState<"no" | "sent" | "off">("no");
  const linkEmail = useEmailLink((link) => {
    if (link.email !== "") change({ email: link.email });
    setCode(link.code);
  });

  async function emailCode() {
    if (isSubmitting || isEmailing) return;
    if (!looksLikeEmail(email)) {
      setError(EMAIL_PROBLEM);
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsEmailing(true);
    try {
      setEmailed((await requestReset({ email })) ? "sent" : "off");
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setIsEmailing(false);
    }
  }

  async function handleReset() {
    if (isSubmitting) return;
    if (changed) {
      router.replace("/sign-in");
      return;
    }
    if (email.trim().length === 0 || code.trim().length === 0) {
      setError("Enter your email and your reset code.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your new password.`);
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await resetWithCode({ email, code, newPassword: password });
    } catch (e) {
      setError(getErrorMessage(e));
      setIsSubmitting(false);
      return;
    }
    try {
      // On success the root layout's auth guard switches to the app.
      await signIn("password", { email, password, flow: "signIn" });
    } catch {
      // The password is changed even if signing in hiccups.
      setChanged(true);
      setCode("");
      setPassword("");
      setError("Your password is changed. Sign in with it.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthFormScreen
      title="Forgot password?"
      subtitle={SUBTITLES[emailed]}
      error={error}
      button={changed ? "Go to sign in" : "Save and sign in"}
      isBusy={isSubmitting}
      onSubmit={() => void handleReset()}
      link={
        changed || emailed === "off"
          ? undefined
          : {
              label: isEmailing
                ? "Sending…"
                : emailed === "sent"
                  ? "Send it again"
                  : "Email me a code",
              onPress: () => void emailCode(),
            }
      }
    >
      <EmailField autoFocus={email === "" && linkEmail === ""} returnKeyType="next" />
      <CodeField
        label="Reset code"
        hint={`It works once, within ${RESET_CODE.hours} hours.`}
        value={code}
        onChange={setCode}
      />
      <PasswordField
        label="New password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters. You're signed out everywhere else.`}
        isNew
        value={password}
        onChangeText={setPassword}
        returnKeyType="go"
        onSubmitEditing={() => void handleReset()}
      />
    </AuthFormScreen>
  );
}
