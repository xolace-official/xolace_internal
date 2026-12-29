import type { JSX } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { button } from "@/constants/theme";

import { fonts, usePageColors } from "./theme";

type PillButtonProps = {
  label: string;
  onPress: () => void;
  /**
   * "primary": the page's main action, in the primary colour.
   * "secondary": everything else: a quiet grey or cream pill.
   * "danger": the yes to something that takes away (deactivate, revoke).
   */
  variant?: "primary" | "secondary" | "danger";
  /** What it does, for screen readers, when the label alone doesn't say. */
  hint?: string;
  isDisabled?: boolean;
  isLoading?: boolean;
};

const TONES = {
  primary: { fill: "bg-primary", ink: "text-primary-foreground" },
  secondary: { fill: "bg-secondary", ink: "text-secondary-foreground" },
  danger: { fill: "bg-danger", ink: "text-danger-foreground" },
} as const;

/** The app's full-width button, the same size everywhere: pages, forms, sheets and cards. */
export function PillButton({
  label,
  onPress,
  variant = "primary",
  hint,
  isDisabled = false,
  isLoading = false,
}: PillButtonProps): JSX.Element {
  const disabled = isDisabled || isLoading;
  const c = usePageColors();
  const tone = TONES[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled, busy: isLoading }}
      disabled={disabled}
      onPress={onPress}
      style={{ height: button.large }}
      className={`w-full flex-row items-center justify-center gap-2 rounded-full px-5 active:opacity-80 disabled:opacity-50 ${tone.fill}`}
    >
      {isLoading ? (
        <ActivityIndicator
          color={
            variant === "secondary" ? c.secondaryText : variant === "danger" ? c.page : c.onPrimary
          }
        />
      ) : null}
      {/* One line, shrinking a little when two pills share a row (e.g. "Ask for more time"). */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        style={{ fontFamily: fonts.bold }}
        className={`shrink text-base ${tone.ink}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Two pills side by side (or one full width). */
export function PillRow({ children }: { children: JSX.Element[] | JSX.Element }): JSX.Element {
  const items = Array.isArray(children) ? children : [children];
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      {items.map((child, index) => (
        <View key={index} style={{ flex: 1 }}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** A quieter action under a page's main button: just the words. */
export function LinkButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: button.small,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
