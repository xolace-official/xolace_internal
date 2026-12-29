import { useLocalSearchParams } from "expo-router";
import { useEffect, useEffectEvent, useRef } from "react";

import { normalizeInviteCode } from "@convex/lib/inviteCodes";

export type EmailLink = { email: string; code: string; proof: string };

/**
 * What the button in an email brought along (cadence://<screen>?email=…&code=…), handed over once
 * for each link, so what's changed afterwards stays changed. Returns the link's email.
 */
export function useEmailLink(onLink: (link: EmailLink) => void): string {
  const params = useLocalSearchParams<{ email?: string; code?: string; proof?: string }>();
  const email = typeof params.email === "string" ? params.email.trim() : "";
  const code = normalizeInviteCode(params.code).slice(0, 8);
  const proof = normalizeInviteCode(params.proof).slice(0, 32);

  const handOver = useEffectEvent(onLink);
  const last = useRef("");
  useEffect(() => {
    const key = `${email} ${code}`;
    if (code === "" || last.current === key) return;
    last.current = key;
    handOver({ email, code, proof });
  }, [email, code, proof]);
  return email;
}
