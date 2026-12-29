import { useRouter } from "expo-router";
import { useState, type JSX } from "react";

import { INVITE_DAYS } from "@convex/lib/constants";

import { EMAIL_PROBLEM, looksLikeEmail, useAuthDraft } from "@/components/auth/auth-draft";
import { AuthFormScreen } from "@/components/auth/auth-form-screen";
import { CodeField } from "@/components/auth/code-field";
import { EmailField } from "@/components/auth/email-field";
import { useEmailLink } from "@/components/auth/use-email-link";

/**
 * Joining, step 1: the email you were invited with and the code that came with it. The button in
 * the invite email opens this page with both filled in (useEmailLink).
 */
export default function SignUpScreen(): JSX.Element {
  const router = useRouter();
  const { email, code, change } = useAuthDraft();
  const [error, setError] = useState<string | null>(null);
  const linkEmail = useEmailLink(change);

  function next() {
    if (!looksLikeEmail(email)) {
      setError(EMAIL_PROBLEM);
      return;
    }
    if (code.length < 8) {
      setError("Enter all 8 letters and numbers of your invite code.");
      return;
    }
    setError(null);
    router.push("/about-you");
  }

  return (
    <AuthFormScreen
      title="Join your team"
      subtitle="Use the email you were invited with, and the code you were sent."
      error={error}
      button="Next"
      onSubmit={next}
      link={{ label: "Already joined? Sign in", onPress: () => router.replace("/sign-in") }}
    >
      <EmailField autoFocus={email === "" && linkEmail === ""} returnKeyType="next" />
      <CodeField
        label="Invite code"
        hint={`It works once, for ${INVITE_DAYS} days.`}
        value={code}
        onChange={(text) => change({ code: text })}
      />
    </AuthFormScreen>
  );
}
