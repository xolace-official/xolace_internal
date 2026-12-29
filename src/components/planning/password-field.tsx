import { useState, type JSX } from "react";
import { Pressable, View, type TextInputProps } from "react-native";

import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { button } from "@/constants/theme";

import { FieldFrame, FieldInput } from "./field";

/** A password, hidden as it's typed, with the eye that shows it. */
export function PasswordField({
  label,
  hint,
  isNew = false,
  ...input
}: {
  label: string;
  hint?: string;
  /** Being chosen now: the phone offers a strong one and saves it. */
  isNew?: boolean;
} & Omit<TextInputProps, "secureTextEntry">): JSX.Element {
  const c = usePageColors();
  const [isShown, setIsShown] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  return (
    <FieldFrame label={label} hint={hint} isFocused={isFocused}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <FieldInput
          accessibilityLabel={label}
          accessibilityHint={hint}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={isNew ? "new-password" : "current-password"}
          textContentType={isNew ? "newPassword" : "password"}
          {...input}
          secureTextEntry={!isShown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={{ flex: 1 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isShown ? "Hide password" : "Show password"}
          onPress={() => setIsShown((shown) => !shown)}
          style={({ pressed }) => ({
            width: button.small,
            height: button.small,
            marginRight: -10,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Sym symbol={isShown ? symbols.eyeOff : symbols.eye} size={21} color={c.muted} />
        </Pressable>
      </View>
    </FieldFrame>
  );
}
