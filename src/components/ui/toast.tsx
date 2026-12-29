import { Ionicons } from "@expo/vector-icons";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fonts, usePageColors } from "./theme";

/** How long a confirmation stays before it fades. */
const SHOW_MS = 2600;

type Tone = "done" | "problem";
type Toast = { id: number; message: string; tone: Tone };
/** `problem`: something with no form or card to show it in, e.g. a refresh that failed. */
type ShowToast = (message: string, tone?: Tone) => void;

const ToastContext = createContext<ShowToast | null>(null);

/**
 * Says an action worked ("Update posted", "Request approved"), after the team found Cadence gave no
 * feedback once a save went through. Call it after the save succeeds; errors keep showing in the
 * form or card, where they can be fixed.
 */
export function useToast(): ShowToast {
  const show = use(ToastContext);
  if (show === null) throw new Error("useToast needs <ToastProvider> (the root layout).");
  return show;
}

/**
 * Shows confirmations over every screen: a pill in the theme's strongest colour (black, or
 * off-white in dark mode) with a green tick, at the top of
 * the screen. It slides in (fades with Reduce Motion), stays a moment and fades away; a new
 * one replaces it. Screen readers hear it. On iOS a card that's still closing sits above it, which
 * is why it's shown once the card's save is done.
 */
export function ToastProvider({ children }: { children: ReactNode }): JSX.Element {
  const [toast, setToast] = useState<Toast | null>(null);
  const next = useRef(0);
  const clear = useCallback(() => setToast(null), []);
  const show = useCallback<ShowToast>((message, tone = "done") => {
    next.current += 1;
    setToast({ id: next.current, message, tone });
    AccessibilityInfo.announceForAccessibility(message);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <View style={styles.layer}>
        {toast !== null ? <ToastPill key={toast.id} toast={toast} onDone={clear} /> : null}
      </View>
    </ToastContext>
  );
}

function ToastPill({
  toast: { message, tone },
  onDone,
}: {
  toast: Toast;
  onDone: () => void;
}): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const shown = useSharedValue(0);
  // Slides down from the top.
  const from = -16;

  useEffect(() => {
    shown.set(
      reduced ? withTiming(1, { duration: 160 }) : withSpring(1, { damping: 18, stiffness: 220 })
    );
    const hide = setTimeout(() => shown.set(withTiming(0, { duration: 220 })), SHOW_MS);
    const done = setTimeout(onDone, SHOW_MS + 260);
    return () => {
      clearTimeout(hide);
      clearTimeout(done);
    };
  }, [onDone, reduced, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get()),
    transform: [{ translateY: reduced ? 0 : (1 - shown.get()) * from }],
  }));

  return (
    <Animated.View
      style={[
        styles.pill,
        { top: insets.top + 8, alignSelf: "center" },
        { backgroundColor: c.text },
        style,
      ]}
    >
      <View style={[styles.tick, tone === "problem" ? { backgroundColor: c.danger } : null]}>
        <Ionicons
          name={tone === "problem" ? "alert" : "checkmark"}
          size={14}
          color={tone === "problem" ? c.page : colors.ink}
        />
      </View>
      <Text
        numberOfLines={2}
        style={{ fontFamily: fonts.bold, fontSize: 14, color: c.page, flexShrink: 1 }}
      >
        {message}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Over everything, without taking taps from what's underneath.
  layer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    pointerEvents: "box-none",
    zIndex: 1000,
  },
  pill: {
    position: "absolute",
    maxWidth: 420,
    marginHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 999,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 18,
    boxShadow: "0 10px 30px rgba(0,0,0,0.22)",
  },
  tick: {
    width: 24,
    height: 24,
    borderRadius: 999,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
});
