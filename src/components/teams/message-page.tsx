import type { JSX, ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MAX_BOARD_WIDTH } from "@/components/board/board-theme";
import { PAGE_GUTTER } from "@/components/ui/page";
import { fonts, usePageColors } from "@/components/ui/theme";

/** A page that says one thing: a picture, a title and a line in the middle, buttons at the bottom. */
export function MessagePage({
  art,
  title,
  message,
  children,
}: {
  art: ReactNode;
  title: string;
  message: string;
  /** The buttons. */
  children: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        paddingTop: insets.top,
        paddingHorizontal: PAGE_GUTTER,
        paddingBottom: insets.bottom + 12,
        backgroundColor: c.page,
      }}
    >
      <View
        style={{ flex: 1, maxWidth: 360, alignItems: "center", justifyContent: "center", gap: 8 }}
      >
        {art}
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.4}
          style={{
            marginTop: 18,
            textAlign: "center",
            fontFamily: fonts.extraBold,
            fontSize: 27,
            lineHeight: 33,
            letterSpacing: -0.8,
            color: c.text,
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            textAlign: "center",
            fontFamily: fonts.medium,
            fontSize: 16,
            lineHeight: 24,
            color: c.muted,
          }}
        >
          {message}
        </Text>
      </View>
      <View style={{ width: "100%", maxWidth: MAX_BOARD_WIDTH - PAGE_GUTTER * 2, gap: 6 }}>
        {children}
      </View>
    </View>
  );
}
