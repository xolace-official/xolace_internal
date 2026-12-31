import type { JSX } from "react";
import { Pressable } from "react-native";

import { button } from "@/constants/theme";

import { Sym, symbols, type SymbolSpec } from "./sym";
import { usePageColors } from "./theme";

/**
 * The round button at the top right of a page. The + that makes something new is always filled: black
 * with the page's off-white on it, and the other way round in the dark theme. The rest are quiet.
 */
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
  const isFilled = symbol === symbols.add;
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
        backgroundColor: isFilled ? c.text : c.panel,
        alignItems: "center",
        justifyContent: "center",
        opacity: isDisabled ? 0.35 : 1,
      }}
    >
      <Sym symbol={symbol} size={20} color={isFilled ? c.page : c.text} weight="semibold" />
    </Pressable>
  );
}
