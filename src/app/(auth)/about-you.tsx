import { useAuthActions } from "@convex-dev/auth/react";
import { Redirect } from "expo-router";
import { useState, type JSX } from "react";

import { INVITE_REJECTED_MESSAGE, MIN_PASSWORD_LENGTH } from "@convex/lib/constants";

import { looksLikeEmail, useAuthDraft } from "@/components/auth/auth-draft";
import { AuthFormScreen } from "@/components/auth/auth-form-screen";
import { useIsOffline } from "@/components/offline-banner";
import { Field } from "@/components/planning/field";
import { PasswordField } from "@/components/planning/password-field";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";

/** Joining, step 2: your name and a password. */
export default function AboutYouScreen(): JSX.Element {
  const { signIn } = useAuthActions();
  const isOffline = useIsOffline();
  const { email, code, proof, name, change } = useAuthDraft();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!looksLikeEmail(email) || code === "") return <Redirect href="/sign-up" />;

  async function handleJoin() {
    if (isSubmitting) return;
    if (name.trim().length === 0) {
      setError("Enter your name.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      // The server only creates the account for an unused, unexpired invite and its code.
      await signIn("password", {
        name,
        email,
        inviteCode: code,
        inviteProof: proof,
        password,
        flow: "signUp",
      });
    } catch (e) {
      // Every refusal reads the same (including "already registered", which Convex Auth reports
      // itself), so sign-up never reveals who is invited.
      setError(getErrorMessage(e, INVITE_REJECTED_MESSAGE));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthFormScreen
      title="About you"
      subtitle="Your team sees your name."
      error={error}
      button="Join"
      isBusy={isSubmitting}
      onSubmit={() => void handleJoin()}
    >
      <Field
        label="Your name"
        value={name}
        onChangeText={(text) => change({ name: text })}
        placeholder="Your full name"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        autoFocus={name === ""}
        returnKeyType="next"
      />
      <PasswordField
        label="Choose a password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        isNew
        value={password}
        onChangeText={setPassword}
        returnKeyType="go"
        onSubmitEditing={() => void handleJoin()}
      />
    </AuthFormScreen>
  );
}
