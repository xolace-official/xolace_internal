import { useMutation } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";

import { api } from "@convex/_generated/api";
import { INVITE_DAYS, INVITE_REJECTED_MESSAGE } from "@convex/lib/constants";

import { EMAIL_PROBLEM, looksLikeEmail, useAuthDraft } from "@/components/auth/auth-draft";
import { AuthFormScreen } from "@/components/auth/auth-form-screen";
import { CodeField } from "@/components/auth/code-field";
import { EmailField } from "@/components/auth/email-field";
import { useEmailLink } from "@/components/auth/use-email-link";
import { useIsOffline } from "@/components/offline-banner";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";

/**
 * Joining, step 1: the email you were invited with and the code that came with it. The button in
 * the invite email opens this page with both filled in (useEmailLink).
 * A new team's head, or whoever is to run Cadence, goes straight on: that email said what it's for.
 */
export default function SignUpScreen(): JSX.Element {
  const router = useRouter();
  const { email, code, name, change } = useAuthDraft();
  const [error, setError] = useState<string | null>(null);
  const openInvite = useMutation(api.invites.open);
  const isOffline = useIsOffline();
  const [isBusy, setIsBusy] = useState(false);
  const linkEmail = useEmailLink((link) => {
    change(link);
    if (link.proof !== "") void open(link, true);
  });

  /** Looks the invite up, to know whose it is, then goes to the next step. */
  async function open(invite: { email: string; code: string }, onlyHead = false) {
    if (isOffline) {
      if (!onlyHead) setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setIsBusy(true);
    try {
      const found = await openInvite({ email: invite.email, code: invite.code });
      if (found === null) {
        setError(INVITE_REJECTED_MESSAGE);
        return;
      }
      change({
        heads: found.isHead ? found.teamName : "",
        runsCadence: found.isSuperAdmin,
        ...(name === "" ? { name: found.name } : {}),
      });
      if (found.isHead || found.isSuperAdmin || !onlyHead) router.push("/about-you");
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setIsBusy(false);
    }
  }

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
    void open({ email, code });
  }

  return (
    <AuthFormScreen
      title="Join your team"
      subtitle="Use the email you were invited with, and the code you were sent."
      error={error}
      button="Next"
      isBusy={isBusy}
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
