import type { JSX, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { button } from "@/constants/theme";

import { useSheet } from "./sheet";
import { Sym, symbols } from "./sym";
import { fonts, usePageColors } from "./theme";

/**
 * The top of every card: what it is (or who it's about, with their picture), a line about it, and
 * an ✕. Swiping down or tapping outside closes the card too.
 */
export function SheetHeader({
  title,
  note,
  leading,
  isBusy = false,
  canClose = true,
  onClose,
}: {
  title: string;
  note?: string;
  /** A picture before the title: the card is about someone. */
  leading?: ReactNode;
  /** Saving: it can't be closed until that's done. */
  isBusy?: boolean;
  /** false: no ✕, for a card that has to be answered (the content locks it too). */
  canClose?: boolean;
  /** Instead of just closing. */
  onClose?: () => void;
}): JSX.Element {
  const c = usePageColors();
  const { close } = useSheet();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 14,
        paddingLeft: 20,
        paddingRight: 8,
        paddingTop: 26,
        paddingBottom: 12,
      }}
    >
      {leading}
      <View
        style={{ flex: 1, minHeight: leading === undefined ? 0 : 46, justifyContent: "center" }}
      >
        <Text
          accessibilityRole="header"
          numberOfLines={4}
          style={{ fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, color: c.text }}
        >
          {title}
        </Text>
        {note !== undefined && note !== "" ? (
          <Text
            style={{
              marginTop: 2,
              fontFamily: fonts.medium,
              fontSize: 14,
              lineHeight: 20,
              color: c.muted,
            }}
          >
            {note}
          </Text>
        ) : null}
      </View>
      {canClose ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          disabled={isBusy}
          onPress={onClose ?? close}
          style={({ pressed }) => ({
            width: button.small,
            height: button.small,
            marginTop: -9,
            alignItems: "center",
            justifyContent: "center",
            opacity: isBusy ? 0.3 : pressed ? 0.5 : 1,
          })}
        >
          <Sym symbol={symbols.close} size={18} color={c.muted} weight="semibold" />
        </Pressable>
      ) : null}
    </View>
  );
}
