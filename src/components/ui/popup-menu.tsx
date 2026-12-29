import { useEffect, useRef, useState, type ComponentRef, type JSX, type ReactNode } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { tick } from "@/lib/haptics";

import { Sym, type SymbolSpec, symbols } from "./sym";
import { fonts, usePageColors } from "./theme";

/** Where the button is on screen, measured as it's pressed. */
type Anchor = { x: number; y: number; width: number; height: number };

type Close = (then?: () => void) => void;

const GAP = 8;
const EDGE = 12;
/** With less room than this under the button, the menu opens above it. */
const ROOM = 220;

/**
 * A menu that pops out of its button, as in WhatsApp or Telegram: tap the button, choose, done. A
 * tap outside or Android's back closes it. `children` gets `close`, to call once something is
 * chosen; give it what to do next to open a form (iOS won't show one over a menu still closing). It fades only with Reduce Motion.
 */
export function PopupMenu({
  trigger,
  width = 260,
  children,
}: {
  trigger: (open: () => void) => ReactNode;
  width?: number;
  children: (close: Close) => ReactNode;
}): JSX.Element {
  const [button, setButton] = useState<ComponentRef<typeof View> | null>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // What to do once the menu has gone.
  const next = useRef<(() => void) | undefined>(undefined);
  const open = () => {
    tick();
    button?.measureInWindow((x, y, w, h) => setAnchor({ x, y, width: w, height: h }));
  };
  return (
    <View ref={setButton} collapsable={false}>
      {trigger(open)}
      {anchor !== null ? (
        <OpenMenu
          anchor={anchor}
          width={width}
          onClosed={() => {
            setAnchor(null);
            const then = next.current;
            next.current = undefined;
            if (then !== undefined) setTimeout(then, 60);
          }}
          onNext={(then) => {
            next.current = then;
          }}
        >
          {children}
        </OpenMenu>
      ) : null}
    </View>
  );
}

function OpenMenu({
  anchor,
  width,
  onClosed,
  onNext,
  children,
}: {
  anchor: Anchor;
  width: number;
  onClosed: () => void;
  onNext: (then: (() => void) | undefined) => void;
  children: (close: Close) => ReactNode;
}): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const shown = useSharedValue(0);

  useEffect(() => {
    shown.set(withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }));
  }, [shown]);
  const close: Close = (then) => {
    onNext(then);
    shown.set(
      withTiming(0, { duration: 120, easing: Easing.out(Easing.quad) }, () => {
        scheduleOnRN(onClosed);
      })
    );
  };

  const below = windowHeight - insets.bottom - EDGE - (anchor.y + anchor.height + GAP);
  const above = anchor.y - GAP - insets.top - EDGE;
  const opensUp = below < ROOM && above > below;
  // Lined up with the button's right edge when it's on the right half, else with its left.
  const isRight = anchor.x + anchor.width / 2 > windowWidth / 2;
  const left = Math.min(
    Math.max(EDGE, isRight ? anchor.x + anchor.width - width : anchor.x),
    windowWidth - EDGE - width
  );
  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: reduceMotion ? 1 : 0.88 + 0.12 * shown.get() }],
  }));

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => close()}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close the menu"
        onPress={() => close()}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
      />
      <Animated.View
        accessibilityViewIsModal
        style={[
          {
            position: "absolute",
            left,
            width,
            ...(opensUp
              ? { bottom: windowHeight - anchor.y + GAP }
              : { top: anchor.y + anchor.height + GAP }),
            maxHeight: opensUp ? above : below,
            overflow: "hidden",
            borderRadius: 18,
            borderCurve: "continuous",
            borderWidth: 1,
            borderColor: c.hairline,
            backgroundColor: c.scheme === "dark" ? c.panelRaised : c.page,
            boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
            transformOrigin: `${isRight ? "right" : "left"} ${opensUp ? "bottom" : "top"}`,
          },
          style,
        ]}
      >
        <ScrollView
          bounces={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingVertical: 6 }}
        >
          {children(close)}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

/**
 * One row of a menu: an optional picture, the words, then what's chosen (`value`), a tick, or an
 * arrow when it leads to more choices.
 */
export function MenuRow({
  label,
  value,
  leading,
  symbol,
  isChosen = false,
  leadsOn = false,
  isBack = false,
  isDanger = false,
  onPress,
}: {
  label: string;
  value?: string;
  leading?: ReactNode;
  symbol?: SymbolSpec;
  isChosen?: boolean;
  leadsOn?: boolean;
  /** The heading of a list of choices: goes back to the first list. */
  isBack?: boolean;
  isDanger?: boolean;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  const color = isDanger ? c.danger : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[isBack ? `Back, ${label}` : label, value].filter(Boolean).join(", ")}
      accessibilityState={{ selected: isChosen }}
      onPress={() => {
        tick();
        onPress();
      }}
      android_ripple={{ color: c.panelHigh }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 48,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: pressed && Platform.OS !== "android" ? c.panelHigh : "transparent",
      })}
    >
      {isBack ? <Sym symbol={symbols.back} size={15} color={c.muted} weight="semibold" /> : null}
      {symbol !== undefined ? <Sym symbol={symbol} size={18} color={color} /> : null}
      {leading}
      <Text
        numberOfLines={1}
        style={{
          flex: 1,
          fontFamily: isBack ? fonts.bold : fonts.medium,
          fontSize: 16,
          color,
        }}
      >
        {label}
      </Text>
      {value !== undefined ? (
        <Text
          numberOfLines={1}
          style={{ maxWidth: 110, fontFamily: fonts.medium, fontSize: 15, color: c.muted }}
        >
          {value}
        </Text>
      ) : null}
      {isChosen ? <Sym symbol={symbols.check} size={15} color={c.text} weight="bold" /> : null}
      {leadsOn ? (
        <Sym symbol={symbols.forward} size={13} color={c.muted} weight="semibold" />
      ) : null}
    </Pressable>
  );
}
