import type { JSX, ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Sym, symbols } from "./sym";
import { usePageColors } from "./theme";

/** A raised card on the page, which opens something. It fills its row. `hasArrow`: an arrow in its corner says so. */
export function Card({
  label,
  hasArrow = false,
  onPress,
  children,
}: {
  label: string;
  hasArrow?: boolean;
  onPress: () => void;
  children: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  const isDark = c.scheme === "dark";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        borderRadius: 24,
        borderCurve: "continuous",
        backgroundColor: isDark ? c.panel : c.page,
        boxShadow: isDark ? undefined : "0 4px 20px rgba(0,0,0,0.09)",
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      {children}
      {hasArrow ? (
        <View style={{ position: "absolute", top: 14, right: 14, pointerEvents: "none" }}>
          <Sym symbol={symbols.arrowUpRight} size={15} color={c.muted} weight="semibold" />
        </View>
      ) : null}
    </Pressable>
  );
}
