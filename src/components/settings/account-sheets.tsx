import { useAction, useMutation } from "convex/react";
import { useState, type JSX } from "react";

import { api } from "@convex/_generated/api";
import { MIN_PASSWORD_LENGTH, PROFILE_LIMITS } from "@convex/lib/constants";

import { Field } from "@/components/planning/field";
import { PasswordField } from "@/components/planning/password-field";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SheetScrollView } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

const BODY = { paddingHorizontal: 20, paddingVertical: 14, gap: 20 } as const;

/** The lines of your account you can change, as the page and its card call them. */
export const DETAILS = {
  name: { label: "Name", saved: "Name changed", hint: undefined },
  title: { label: "What you do", saved: "Saved", hint: "e.g. CTO, or Head of design" },
  about: { label: "About you", saved: "Saved", hint: "e.g. I plan the work and check it" },
} as const;
export type Detail = keyof typeof DETAILS;

/** Changes one line of your account. */
export function DetailSheet({
  detail,
  value: current,
  onClose,
}: {
  detail: Detail;
  value: string;
  onClose: () => void;
}): JSX.Element {
  const update = useMutation(api.account.update);
  const toast = useToast();
  const [value, setValue] = useState(current);
  const { label, saved, hint } = DETAILS[detail];
  return (
    <SaveSheet
      title={label}
      isChanged={value.trim() !== current}
      problem={detail === "name" && value.trim() === "" ? "Enter your name." : null}
      onSave={async () => {
        await update({ [detail]: value });
        toast(saved);
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={BODY}>
        <Field
          label="Everyone on the team sees this"
          accessibilityLabel={label}
          value={value}
          onChangeText={setValue}
          placeholder={hint}
          maxLength={PROFILE_LIMITS[detail]}
          autoCapitalize={detail === "name" ? "words" : "sentences"}
          textContentType={detail === "name" ? "name" : undefined}
          autoFocus
        />
      </SheetScrollView>
    </SaveSheet>
  );
}

/** Changes your password: the current one, then the new one. */
export function PasswordSheet({ onClose }: { onClose: () => void }): JSX.Element {
  const change = useAction(api.passwords.change);
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <SaveSheet
      title="Change password"
      note="Your other phones are signed out. This one stays."
      saveLabel="Change password"
      isChanged
      problem={
        current === ""
          ? "Enter your current password."
          : next.length < MIN_PASSWORD_LENGTH
            ? `Use at least ${MIN_PASSWORD_LENGTH} characters for your new password.`
            : null
      }
      onSave={async () => {
        await change({ current, next });
        toast("Password changed");
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={BODY}>
        <PasswordField
          label="Current password"
          value={current}
          onChangeText={setCurrent}
          autoFocus
        />
        <PasswordField
          label="New password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          isNew
          value={next}
          onChangeText={setNext}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}

/** Tells the admins something in the app isn't right. */
export function ProblemSheet({
  version,
  phone,
  onClose,
}: {
  version: string;
  phone: string;
  onClose: () => void;
}): JSX.Element {
  const report = useMutation(api.account.reportProblem);
  const toast = useToast();
  const [text, setText] = useState("");
  return (
    <SaveSheet
      title="Report a problem"
      note="The admins are told, and it shows on the Activity page."
      saveLabel="Send"
      isChanged
      problem={text.trim() === "" ? "Write down what went wrong." : null}
      onSave={async () => {
        await report({ text, version, phone });
        toast("Problem sent to the admins");
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={BODY}>
        <Field
          label="What went wrong?"
          value={text}
          onChangeText={setText}
          placeholder="What you did, and what happened"
          maxLength={PROFILE_LIMITS.problem}
          multiline
          autoFocus
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
