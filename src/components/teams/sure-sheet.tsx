import { useState, type JSX, type ReactNode } from "react";

import { PasswordField } from "@/components/planning/password-field";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SheetScrollView } from "@/components/ui/sheet";

/**
 * A big change to a team, which asks for your password again: what will happen, anything to fill
 * in, then the password. The server checks it (convex/lib/checkPassword.ts).
 */
export function SureSheet({
  title,
  note,
  label,
  problem = null,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  note: string;
  /** The button. */
  label: string;
  /** What's still missing, apart from the password. */
  problem?: string | null;
  onConfirm: (password: string) => Promise<void>;
  onClose: () => void;
  children?: ReactNode;
}): JSX.Element {
  const [password, setPassword] = useState("");
  return (
    <SaveSheet
      title={title}
      note={note}
      saveLabel={label}
      isChanged
      problem={problem ?? (password === "" ? "Enter your password." : null)}
      onSave={() => onConfirm(password)}
      onClose={onClose}
    >
      <SheetScrollView
        contentContainerStyle={{ gap: 20, paddingHorizontal: 20, paddingVertical: 14 }}
      >
        {children}
        <PasswordField
          label="Your password"
          hint="So we know it's you."
          value={password}
          onChangeText={setPassword}
          autoFocus={children === undefined}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
