import type { JSX } from "react";

import { PROFILE_LIMITS } from "@convex/lib/constants";

import { Field } from "@/components/planning/field";

/** Who leads a team: their name and their email, where the way in is sent. */
export function HeadFields({
  name,
  email,
  hint,
  onChange,
}: {
  name: string;
  email: string;
  hint: string;
  onChange: (part: { headName?: string; headEmail?: string }) => void;
}): JSX.Element {
  return (
    <>
      <Field
        label="Head's name"
        value={name}
        onChangeText={(headName) => onChange({ headName })}
        placeholder="Their full name"
        autoCapitalize="words"
        autoComplete="off"
        textContentType="none"
        maxLength={PROFILE_LIMITS.name}
      />
      <Field
        label="Head's email"
        hint={hint}
        value={email}
        onChangeText={(headEmail) => onChange({ headEmail })}
        placeholder="name@company.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        textContentType="none"
      />
    </>
  );
}

/** What's missing before it can be sent, if anything. */
export function headProblem(name: string, email: string): string | null {
  if (name.trim() === "") return "Enter the head's name.";
  return email.includes("@") ? null : "Enter the head's email.";
}
