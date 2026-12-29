import type { JSX } from "react";
import type { TextInputProps } from "react-native";

import { Field } from "@/components/planning/field";

import { useAuthDraft } from "./auth-draft";

/** Your email, remembered from one signed-out page to the next. */
export function EmailField(
  props: Pick<TextInputProps, "autoFocus" | "onSubmitEditing" | "returnKeyType">
): JSX.Element {
  const { email, change } = useAuthDraft();
  return (
    <Field
      label="Email"
      value={email}
      onChangeText={(text) => change({ email: text })}
      placeholder="you@company.com"
      autoCapitalize="none"
      autoComplete="email"
      autoCorrect={false}
      keyboardType="email-address"
      textContentType="username"
      {...props}
    />
  );
}
