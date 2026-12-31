import { useAuthActions } from "@convex-dev/auth/react";
import { Redirect, useRouter } from "expo-router";
import { useState, type JSX } from "react";

import { looksLikeEmail, useAuthDraft } from "@/components/auth/auth-draft";
import { AuthFormScreen } from "@/components/auth/auth-form-screen";
import { useIsOffline } from "@/components/offline-banner";
import { PasswordField } from "@/components/planning/password-field";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { useSignInAgain } from "@/lib/accounts";
import { getErrorMessage } from "@/lib/errors";

/** Signing in, step 2: your password, or the way out if you've forgotten it. */
export default function PasswordScreen(): JSX.Element {
  const { signIn } = useAuthActions();
  const router = useRouter();
  const isOffline = useIsOffline();
  const { email } = useAuthDraft();
  const again = useSignInAgain();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!looksLikeEmail(email)) return <Redirect href="/sign-in" />;

  async function handleSignIn() {
    if (isSubmitting) return;
    if (password.length === 0) {
      setError("Enter your password.");
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      // On success the root layout's auth guard switches to the app.
      await signIn("password", { email, password, flow: "signIn" });
    } catch (e) {
      setError(
        getErrorMessage(
          e,
          "That email and password don't match an account. After several wrong tries, sign-in pauses for a while."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthFormScreen
      title="What's your password?"
      subtitle={
        email === again
          ? `You were signed out of ${again}. Sign in again to carry on.`
          : `For ${email.trim()}`
      }
      error={error}
      button="Sign in"
      isBusy={isSubmitting}
      onSubmit={() => void handleSignIn()}
      link={{ label: "Forgot password?", onPress: () => router.push("/reset-password") }}
    >
      <PasswordField
        label="Password"
        value={password}
        onChangeText={setPassword}
        autoFocus
        returnKeyType="go"
        onSubmitEditing={() => void handleSignIn()}
      />
    </AuthFormScreen>
  );
}
