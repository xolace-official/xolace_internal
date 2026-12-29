import type { JSX, ReactNode } from "react";
import { Pressable } from "react-native";

import { usePageColors } from "./theme";

/** A raised card on the page, which opens something. It fills its row. */
export function Card({
  label,
  onPress,
  children,
}: {
  label: string;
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
    </Pressable>
  );
}
