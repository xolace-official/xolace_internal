import type { JSX } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, FadeInDown, ReduceMotion } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { artShapes, type ArtName } from "./empty-art";
import { PillButton } from "./pill-button";
import { fonts, usePageColors } from "./theme";

const rise = (delay: number) =>
  FadeInDown.duration(420)
    .delay(delay)
    .easing(Easing.out(Easing.cubic))
    .reduceMotion(ReduceMotion.System);

/**
 * Where there's nothing yet, after Telegram's empty folder: a picture of what goes here, a few
 * words, and the one thing to do about it. `fillsPage`: it's all there is, so it sits in the middle
 * of the page; there the button is the page's `footer`, near the thumb, instead of `action`.
 */
export function EmptyState({
  art,
  title,
  text,
  action,
  fillsPage = false,
}: {
  art: ArtName;
  title: string;
  text: string;
  action?: { label: string; onPress: () => void };
  fillsPage?: boolean;
}): JSX.Element {
  const c = usePageColors();
  const { height } = useWindowDimensions();
  const tones = {
    ink: c.text,
    page: c.page,
    pale: c.panelHigh,
    blue: c.primary,
    onBlue: c.onPrimary,
  };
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
      <Animated.View
        entering={rise(0)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Svg width={192} height={160} viewBox="0 0 180 150">
          {artShapes(art).map((shape, i) => (
            <Path
              key={i}
              d={shape.d}
              fill={shape.fill === undefined ? "none" : tones[shape.fill]}
              stroke={shape.line === undefined ? "none" : tones[shape.line]}
              strokeWidth={shape.width ?? 3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View entering={rise(90)} style={{ alignItems: "center" }}>
        <Text
          accessibilityRole="header"
          style={{
            marginTop: 18,
            textAlign: "center",
            fontFamily: fonts.bold,
            fontSize: 21,
            lineHeight: 27,
            letterSpacing: -0.4,
            color: c.text,
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            marginTop: 6,
            maxWidth: 290,
            textAlign: "center",
            fontFamily: fonts.medium,
            fontSize: 15,
            lineHeight: 22,
            color: c.muted,
          }}
        >
          {text}
        </Text>
      </Animated.View>
      {action !== undefined ? (
        <View style={{ marginTop: 22, alignSelf: "stretch", marginHorizontal: -12 }}>
          <PillButton label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}
