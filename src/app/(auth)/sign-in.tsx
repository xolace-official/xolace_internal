import { useRouter } from "expo-router";
import { useState, type JSX } from "react";

import { EMAIL_PROBLEM, looksLikeEmail, useAuthDraft } from "@/components/auth/auth-draft";
import { AuthFormScreen } from "@/components/auth/auth-form-screen";
import { EmailField } from "@/components/auth/email-field";

/**
 * Signing in, step 1: your email. It never says whether the email has an account: that would tell
 * a stranger who is on the team.
 */
export default function SignInScreen(): JSX.Element {
  const router = useRouter();
  const { email } = useAuthDraft();
  const [error, setError] = useState<string | null>(null);

  function next() {
    if (!looksLikeEmail(email)) {
      setError(EMAIL_PROBLEM);
      return;
    }
    setError(null);
    router.push("/password");
  }

  return (
    <AuthFormScreen
      title="What's your email?"
      error={error}
      button="Next"
      onSubmit={next}
      link={{ label: "Have an invite? Join your team", onPress: () => router.replace("/sign-up") }}
    >
      <EmailField autoFocus returnKeyType="next" onSubmitEditing={next} />
    </AuthFormScreen>
  );
}
