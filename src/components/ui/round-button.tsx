import type { JSX } from "react";
import { Pressable } from "react-native";

import { button } from "@/constants/theme";

import { Sym, type SymbolSpec } from "./sym";
import { usePageColors } from "./theme";

/** The round button at the top right of a page. */
export function RoundButton({
  symbol,
  label,
  onPress,
  isDisabled = false,
}: {
  symbol: SymbolSpec;
  label: string;
  onPress: () => void;
  isDisabled?: boolean;
}): JSX.Element {
  const c = usePageColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={6}
      onPress={onPress}
      className="active:opacity-60"
      style={{
        width: button.small,
        height: button.small,
        borderRadius: 999,
        backgroundColor: c.panel,
        alignItems: "center",
        justifyContent: "center",
        opacity: isDisabled ? 0.35 : 1,
      }}
    >
      <Sym symbol={symbol} size={20} color={c.text} weight="semibold" />
    </Pressable>
  );
}
