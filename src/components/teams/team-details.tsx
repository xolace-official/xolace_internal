import { useMutation } from "convex/react";
import { useState, type JSX } from "react";
import type { TextInputProps } from "react-native";

import { api } from "@convex/_generated/api";
import { TEAM_LIMITS } from "@convex/lib/constants";

import { Field } from "@/components/planning/field";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SheetScrollView } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

type DetailInput = Pick<
  TextInputProps,
  "keyboardType" | "autoCapitalize" | "autoCorrect" | "textContentType"
>;
const PLAIN = { autoCapitalize: "none", autoCorrect: false } as const;

/** Each line about a team, as its setup, its page and its sheet call it. */
export const TEAM_DETAILS: Record<
  "name" | "about" | "phone" | "email" | "domain",
  { label: string; example?: string; hint?: string; input?: DetailInput }
> = {
  name: { label: "Team name", input: { autoCapitalize: "words" } },
  about: { label: "What the team does", example: "e.g. Snacks and drinks made in Ghana" },
  phone: {
    label: "Phone",
    example: "+233 20 000 0000",
    input: { keyboardType: "phone-pad", textContentType: "telephoneNumber" },
  },
  email: {
    label: "Email for the team",
    example: "hello@company.com",
    input: { ...PLAIN, keyboardType: "email-address" },
  },
  domain: {
    label: "Company email domain",
    example: "company.com",
    hint: "If you add it, only people with this email can join.",
    input: { ...PLAIN, keyboardType: "url" },
  },
};
export type TeamDetail = keyof typeof TEAM_DETAILS;

/** The head changes one line about the team. */
export function TeamDetailSheet({
  detail,
  value: current,
  onClose,
}: {
  detail: TeamDetail;
  value: string;
  onClose: () => void;
}): JSX.Element {
  const update = useMutation(api.myTeam.update);
  const toast = useToast();
  const [value, setValue] = useState(current);
  const { label, example, hint, input } = TEAM_DETAILS[detail];
  return (
    <SaveSheet
      title={label}
      isChanged={value.trim() !== current}
      problem={detail === "name" && value.trim() === "" ? "Enter your team's name." : null}
      onSave={async () => {
        await update({ [detail]: value });
        toast("Saved");
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14 }}>
        <Field
          label="Everyone on the team sees this"
          accessibilityLabel={label}
          hint={hint}
          value={value}
          onChangeText={setValue}
          placeholder={example}
          maxLength={TEAM_LIMITS[detail]}
          autoFocus
          {...input}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
