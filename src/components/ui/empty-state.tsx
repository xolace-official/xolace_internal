import type { JSX } from "react";
import { Text, useWindowDimensions, View } from "react-native";

import { PillButton } from "./pill-button";
import { Sym, type SymbolSpec } from "./sym";
import { fonts, usePageColors } from "./theme";

/**
 * Where there's nothing yet: a picture of what goes here, a few words, and the one thing to do about
 * it. `fillsPage`: it's all there is, so it sits in the middle of the page instead of at the top.
 */
export function EmptyState({
  symbol,
  title,
  text,
  action,
  fillsPage = false,
}: {
  symbol: SymbolSpec;
  title: string;
  text: string;
  action?: { label: string; onPress: () => void };
  fillsPage?: boolean;
}): JSX.Element {
  const c = usePageColors();
  const { height } = useWindowDimensions();
  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 20,
        paddingHorizontal: 12,
        // What's left under a title and a row of choices, about half the screen.
        minHeight: fillsPage ? height * 0.5 : undefined,
      }}
    >
      <View
        style={{
          width: 84,
          height: 84,
          borderRadius: 42,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.panelHigh,
        }}
      >
        <Sym symbol={symbol} size={34} color={c.text} />
      </View>
      <Text
        style={{
          marginTop: 20,
          textAlign: "center",
          fontFamily: fonts.bold,
          fontSize: 20,
          lineHeight: 26,
          letterSpacing: -0.3,
          color: c.text,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          marginTop: 6,
          maxWidth: 280,
          textAlign: "center",
          fontFamily: fonts.medium,
          fontSize: 15,
          lineHeight: 22,
          color: c.muted,
        }}
      >
        {text}
      </Text>
      {action !== undefined ? (
        <View style={{ marginTop: 22, width: "100%", maxWidth: 240 }}>
          <PillButton label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}
