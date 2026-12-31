import { createContext, use, useMemo, useState, type JSX, type ReactNode } from "react";

/** What has been typed so far while signing in or joining, kept as you move between the steps. */
type Draft = {
  email: string;
  code: string;
  /** The secret in an invite email's button: joining with it confirms the address. */
  proof: string;
  name: string;
  /** The team this invite makes them the head of; empty for everyone else. */
  heads: string;
  /** The invite is to run Cadence itself. */
  runsCadence: boolean;
};
type AuthDraft = Draft & { change: (part: Partial<Draft>) => void };

const DraftContext = createContext<AuthDraft | null>(null);

/** Wraps the signed-out pages. Never written to the phone, never holds a password. */
export function AuthDraftProvider({
  email = "",
  children,
}: {
  /** To start from: the account to sign in to again. */
  email?: string;
  children: ReactNode;
}): JSX.Element {
  const [draft, setDraft] = useState<Draft>({
    email,
    code: "",
    proof: "",
    name: "",
    heads: "",
    runsCadence: false,
  });
  const value = useMemo(
    () => ({
      ...draft,
      change: (part: Partial<Draft>) => setDraft((before) => ({ ...before, ...part })),
    }),
    [draft]
  );
  return <DraftContext value={value}>{children}</DraftContext>;
}

export function useAuthDraft(): AuthDraft {
  const draft = use(DraftContext);
  if (draft === null) throw new Error("useAuthDraft needs <AuthDraftProvider>.");
  return draft;
}

/** Enough to go to the next step; the server decides the rest. */
export const looksLikeEmail = (email: string): boolean => /^\S+@\S+\.\S+$/.test(email.trim());
export const EMAIL_PROBLEM = "Enter your email, like you@company.com.";
