import { useAuthActions } from "@convex-dev/auth/react";
import { Redirect } from "expo-router";
import { useState, type JSX } from "react";

import { INVITE_REJECTED_MESSAGE, MIN_PASSWORD_LENGTH } from "@convex/lib/constants";

import { looksLikeEmail, useAuthDraft } from "@/components/auth/auth-draft";
import { AuthFormScreen } from "@/components/auth/auth-form-screen";
import { useIsOffline } from "@/components/offline-banner";
import { Field, LockedField } from "@/components/planning/field";
import { PasswordField } from "@/components/planning/password-field";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";

/**
 * Joining, step 2: your name and a password. For the head of a new team it's the first of four
 * steps (components/teams/team-setup.tsx has the rest), with the email it was sent to, settled.
 */
export default function AboutYouScreen(): JSX.Element {
  const { signIn } = useAuthActions();
  const isOffline = useIsOffline();
  const { email, code, proof, name, heads, runsCadence, change } = useAuthDraft();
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

  const isHead = heads !== "";
  return (
    <AuthFormScreen
      title={isHead ? "Welcome to Cadence" : "About you"}
      subtitle={
        isHead
          ? `First, your account. Then ${heads}.`
          : runsCadence
            ? "This is the account that runs Cadence."
            : "Your team sees your name."
      }
      step={isHead ? { at: 1, of: 4 } : undefined}
      error={error}
      button={isHead ? "Next" : "Join"}
      isBusy={isSubmitting}
      onSubmit={() => void handleJoin()}
    >
      {isHead ? (
        <LockedField
          label="Email"
          value={email.trim().toLowerCase()}
          hint="It's how you sign in, so it can't be changed."
        />
      ) : null}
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
