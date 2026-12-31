import type { JSX, ReactNode } from "react";
import { Platform, Pressable, View } from "react-native";

import { Sym, type SymbolSpec } from "./sym";
import { usePageColors } from "./theme";

/** The page's side margin, which a row's press highlight runs across. */
const MARGIN = 20;

/**
 * A row in a plain list, as in the phone's own apps: the whole width lights up while pressed
 * (a ripple on Android), and the line between rows starts at the words, not under the picture.
 */
export function ListRow({
  leading,
  leadingWidth,
  accessibilityLabel,
  accessibilityHint,
  isFirst,
  minHeight = 72,
  hasLine = true,
  onPress,
  onLongPress,
  children,
}: {
  /** Null: the words start at the margin. */
  leading: ReactNode;
  leadingWidth: number;
  accessibilityLabel: string;
  accessibilityHint?: string;
  isFirst: boolean;
  minHeight?: number;
  /** The hairline above the row (never above the first). */
  hasLine?: boolean;
  /** Left out: a row that only says something. */
  onPress?: () => void;
  /** More to do with it, in a card. Say so in `accessibilityHint`. */
  onLongPress?: () => void;
  children: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  return (
    <Pressable
      accessible
      disabled={onPress === undefined}
      accessibilityRole={onPress !== undefined ? "button" : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onLongPress={onLongPress}
      android_ripple={{ color: c.panelHigh }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        marginHorizontal: -MARGIN,
        paddingHorizontal: MARGIN,
        backgroundColor: pressed && Platform.OS !== "android" ? c.panel : "transparent",
      })}
    >
      {leading !== null ? (
        <View style={{ width: leadingWidth, alignItems: "center" }}>{leading}</View>
      ) : null}
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          minHeight,
          paddingVertical: 12,
          borderTopWidth: isFirst || !hasLine ? 0 : 1,
          borderTopColor: c.hairline,
        }}
      >
        {children}
      </View>
    </Pressable>
  );
}

/** A row's icon: a plain outline in the text colour, or red for something that takes away. */
export function RowIcon({
  symbol,
  isDanger = false,
}: {
  symbol: SymbolSpec;
  isDanger?: boolean;
}): JSX.Element {
  const c = usePageColors();
  return <Sym symbol={symbol} size={24} color={isDanger ? c.danger : c.text} />;
}
