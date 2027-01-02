import { useIsFocused, useScrollToTop } from "expo-router";
import { useRef, useState, type JSX, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MAX_BOARD_WIDTH } from "@/components/board/board-theme";
import { StatusBar } from "@/components/ui/status-bar";
import { button } from "@/constants/theme";
import { useKeyboardShown } from "@/lib/use-keyboard-shown";

import { PullToRefresh } from "./pull-to-refresh";
import { Sym, symbols } from "./sym";
import { fonts, usePageColors } from "./theme";

/** The space either side of a page's column. */
export const PAGE_GUTTER = 20;
const BAR_HEIGHT = 52;
/** The big title's space above it, inside the scrolling part. */
const TITLE_TOP = 4;
/** How much of the hairline colour the line under the bar takes: faint. */
const LINE_STRENGTH = 0.6;

export type PageProps = {
  /** The big title. As it scrolls away, a small one takes its place in the bar. */
  title?: string;
  /** A grey line under the title; a link with `onSubtitlePress`. */
  subtitle?: string;
  onSubtitlePress?: () => void;
  /** What tapping the subtitle does, for screen readers. */
  subtitleHint?: string;
  /** One step of several: how far along, in the bar, in place of the small title. */
  step?: { at: number; of: number };
  /** Shown instead of the big title, with its own words (e.g. a person's picture and name). */
  hero?: ReactNode;
  /** Top left: back (a pushed page), an ✕ (a form), or nothing (a tab). */
  leading?: { kind: "back" | "close"; onPress: () => void };
  /** A tab's top left: a round button that opens a menu of its parts (Talks). */
  menu?: ReactNode;
  /** Top right, e.g. a round edit button. */
  action?: ReactNode;
  /** Pinned under the page: its main button. */
  footer?: ReactNode;
  /** The page is empty and the footer is part of that picture: no line over it. */
  isEmpty?: boolean;
  /** Floats over the bottom of the page, which leaves room to scroll clear of it (SwitchAccount). */
  floating?: ReactNode;
  /** false: nothing on it can change by itself (help, about), so it can't be pulled to refresh. */
  canRefresh?: boolean;
  /** A form: it makes room for the keyboard and keeps its button above it. A modal when it has an ✕. */
  isForm?: boolean;
  children: ReactNode;
};

/**
 * Every page's frame: a big title that scrolls with the page under an empty bar. Once the title
 * has gone, a small one takes its place in the bar, over a faint line: in the middle on a page
 * with a back button (WhatsApp), at the top left on a tab (Airbnb).
 */
export function Page({
  title,
  subtitle,
  onSubtitlePress,
  subtitleHint,
  step,
  hero,
  leading,
  menu,
  action,
  footer,
  isEmpty = false,
  floating,
  canRefresh = true,
  isForm = false,
  children,
}: PageProps): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const keyboardShown = useKeyboardShown();
  const { height: windowHeight } = useWindowDimensions();
  // An iOS form is a sheet that starts below the status bar, so the keyboard's place has to be
  // counted from the sheet's own top.
  const [height, setHeight] = useState(windowHeight);
  // Over the tab bar, which already leaves room for the phone's own bar.
  const isTab = !isForm && leading === undefined;
  const isModal = isForm && leading?.kind === "close";
  const isSheet = isModal && Platform.OS === "ios";

  // Tapping the open tab again goes back to the top.
  const scroller = useRef<Animated.ScrollView>(null);
  useScrollToTop(scroller);

  const scrollY = useSharedValue(0);
  const titleHeight = useSharedValue(40);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  // 0 while the big title shows, 1 once it has gone under the bar.
  const docked = useDerivedValue(() => {
    const gone = TITLE_TOP + titleHeight.get();
    return interpolate(scrollY.get(), [gone - 18, gone], [0, 1], Extrapolation.CLAMP);
  });
  const barTitle = useAnimatedStyle(() => ({
    opacity: docked.get(),
    transform: [{ translateY: reduceMotion ? 0 : (1 - docked.get()) * 8 }],
  }));
  const barLine = useAnimatedStyle(() => ({ opacity: docked.get() * LINE_STRENGTH }));
  // With a button at the top left the small title sits in the middle; else it goes there itself.
  const isCentred = leading !== undefined || menu !== undefined;

  const subtitleStyle = { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: c.muted };
  const hasTitle = title !== undefined && title !== "";

  const page = (
    <>
      {/* Behind an iOS form's sheet the screen goes dark, in both themes: white time and battery. */}
      {isFocused ? <StatusBar style={isSheet ? "light" : c.statusBar} /> : null}
      <View style={{ paddingTop: isSheet ? 8 : insets.top }}>
        <View
          style={{
            height: BAR_HEIGHT,
            flexDirection: "row",
            alignItems: "center",
            paddingLeft: menu === undefined ? 8 : PAGE_GUTTER,
            paddingRight: PAGE_GUTTER,
          }}
        >
          {hasTitle && step === undefined ? (
            <Animated.View
              // The big title is the one a screen reader reads.
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                {
                  position: "absolute",
                  left: isCentred ? 72 : PAGE_GUTTER,
                  right: 72,
                  alignItems: isCentred ? "center" : "flex-start",
                  pointerEvents: "none",
                },
                barTitle,
              ]}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={{
                  fontFamily: fonts.bold,
                  fontSize: isCentred ? 17 : 21,
                  letterSpacing: isCentred ? 0 : -0.4,
                  color: c.text,
                }}
              >
                {title}
              </Text>
            </Animated.View>
          ) : null}
          {leading !== undefined ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={leading.kind === "back" ? "Back" : "Close"}
              onPress={leading.onPress}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.5 : 1,
              })}
            >
              <Sym
                symbol={leading.kind === "back" ? symbols.back : symbols.close}
                size={leading.kind === "back" ? 22 : 20}
                color={c.text}
                weight="semibold"
              />
            </Pressable>
          ) : null}
          {menu}
          {step === undefined ? <View style={{ flex: 1 }} /> : <Steps {...step} />}
          {action}
        </View>
        <Animated.View style={[{ height: 1, backgroundColor: c.hairline }, barLine]} />
      </View>

      <Animated.ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={canRefresh && !isForm ? <PullToRefresh /> : undefined}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={!isForm}
        contentContainerStyle={{
          alignItems: "center",
          paddingHorizontal: PAGE_GUTTER,
          paddingBottom:
            (footer !== undefined ? 32 : insets.bottom + 40) +
            (floating !== undefined ? button.large + 16 : 0),
        }}
      >
        <View style={{ width: "100%", maxWidth: MAX_BOARD_WIDTH - PAGE_GUTTER * 2 }}>
          {hero !== undefined ? (
            <View
              style={{ paddingTop: TITLE_TOP }}
              onLayout={(event) => titleHeight.set(event.nativeEvent.layout.height)}
            >
              {hero}
            </View>
          ) : hasTitle ? (
            <View style={{ paddingTop: TITLE_TOP, paddingBottom: 18, gap: 4 }}>
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.4}
                onLayout={(event) => titleHeight.set(event.nativeEvent.layout.height)}
                style={{
                  fontFamily: fonts.extraBold,
                  fontSize: 30,
                  lineHeight: 36,
                  letterSpacing: -0.9,
                  color: c.text,
                }}
              >
                {title}
              </Text>
              {subtitle === undefined ? null : onSubtitlePress !== undefined ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityHint={subtitleHint}
                  hitSlop={8}
                  onPress={onSubtitlePress}
                  className="self-start active:opacity-60"
                >
                  <Text style={subtitleStyle}>
                    {subtitle}
                    <Text style={{ fontFamily: fonts.bold, color: c.text }}>{" ›"}</Text>
                  </Text>
                </Pressable>
              ) : (
                <Text style={subtitleStyle}>{subtitle}</Text>
              )}
            </View>
          ) : null}
          {children}
        </View>
      </Animated.ScrollView>

      {floating !== undefined ? (
        <View
          style={{ position: "absolute", left: 0, right: 0, bottom: 0, pointerEvents: "box-none" }}
        >
          {floating}
        </View>
      ) : null}

      {/* While someone types on a page, its button steps aside; a form's rises with the keyboard. */}
      {footer !== undefined && (isForm || !keyboardShown) ? (
        <View
          style={{
            alignItems: "center",
            paddingHorizontal: PAGE_GUTTER,
            paddingTop: 12,
            paddingBottom: (keyboardShown || isTab ? 12 : insets.bottom + 12) + (isEmpty ? 10 : 0),
            borderTopWidth: isEmpty ? 0 : 1,
            borderTopColor: c.hairline,
            backgroundColor: c.page,
          }}
        >
          <View style={{ width: "100%", maxWidth: MAX_BOARD_WIDTH - PAGE_GUTTER * 2 }}>
            {footer}
          </View>
        </View>
      ) : null}
    </>
  );

  if (!isForm) {
    // iOS makes room for the keyboard by itself (automaticallyAdjustKeyboardInsets); Android doesn't.
    if (Platform.OS === "ios") {
      return <View style={{ flex: 1, backgroundColor: c.page }}>{page}</View>;
    }
    return (
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.page }} behavior="padding">
        {page}
      </KeyboardAvoidingView>
    );
  }
  return (
    <View
      style={{ flex: 1, backgroundColor: c.page }}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={isSheet ? Math.max(0, windowHeight - height) : 0}
      >
        {page}
      </KeyboardAvoidingView>
    </View>
  );
}

/** How far along: a short line for each step, filled up to this one, then "2 of 4". */
function Steps({ at, of }: { at: number; of: number }): JSX.Element {
  const c = usePageColors();
  return (
    <View
      accessible
      accessibilityLabel={`Step ${at} of ${of}`}
      style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 12 }}
    >
      {Array.from({ length: of }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            backgroundColor: i < at ? c.text : c.panelHigh,
          }}
        />
      ))}
      <Text
        maxFontSizeMultiplier={1.2}
        style={{ marginLeft: 8, fontFamily: fonts.medium, fontSize: 13, color: c.muted }}
      >
        {at} of {of}
      </Text>
    </View>
  );
}
