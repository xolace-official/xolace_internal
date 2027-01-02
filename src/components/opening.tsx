import { Canvas, Path, useClock, usePathValue } from "@shopify/react-native-skia";
import { useEffect, useState, type JSX } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import {
  DOT_COUNT,
  DOT_FIELD_ASPECT,
  dotFieldScale,
  OPENING_SECONDS,
  openingPosition,
  openingRadius,
} from "@/components/auth/dot-formations";
import { SLOW_MS, useIsLoadingScreen } from "@/components/loading-screen";
import { useIsOffline } from "@/components/offline-banner";
import { StatusBar } from "@/components/ui/status-bar";
import { usePageColors } from "@/components/ui/theme";

/** The welcome page's dots, at the welcome page's size. */
const MAX_WIDTH = 420;
/** The word stays this long before the app shows, so it can be read. */
const HOLD_MS = 450;
const LEAVE_MS = 340;
/** The app counts as ready once nothing has been loading for this long. */
const QUIET_MS = 120;

/**
 * Opening Cadence, over the app while it loads: the splash picture's dot bursts into the welcome
 * page's dots, and they gather into the word "cadence". Still loading? They carry on as they do on
 * the welcome page. Then they open out as the app shows through. With Reduce Motion the word is
 * simply there, then fades.
 */
export function Opening({
  isReady,
  isQuick,
  onDone,
}: {
  /** The app has what it needs to show its first page. */
  isReady: boolean;
  /** Changing account: straight to the word, no show. */
  isQuick: boolean;
  onDone: () => void;
}): JSX.Element {
  const c = usePageColors();
  const { width: windowWidth } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const isStill = reduceMotion || isQuick;
  const isLoading = useIsLoadingScreen();
  const isOffline = useIsOffline();
  const [hasSpelled, setHasSpelled] = useState(isStill);

  const width = Math.min(windowWidth - 48, MAX_WIDTH);
  const height = Math.round(width * DOT_FIELD_ASPECT);
  const scale = dotFieldScale(width);
  const clock = useClock();
  const path = usePathValue((builder) => {
    "worklet";
    const t = reduceMotion ? OPENING_SECONDS : clock.value / 1000 + (isQuick ? OPENING_SECONDS : 0);
    const radius = openingRadius(width, t);
    for (let i = 0; i < DOT_COUNT; i++) {
      const [x, y] = openingPosition(i, t);
      builder.addCircle(width / 2 + x * scale, height / 2 + y * scale, radius);
    }
  });

  useEffect(() => {
    if (hasSpelled) return;
    const timer = setTimeout(() => setHasSpelled(true), OPENING_SECONDS * 1000 + HOLD_MS);
    return () => clearTimeout(timer);
  }, [hasSpelled]);

  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  // Offline, or on a very slow connection, it doesn't wait: the page underneath says why.
  const canLeave = hasSpelled && ((isReady && !isLoading) || isOffline || isSlow);
  const leaving = useSharedValue(0);
  useEffect(() => {
    if (!canLeave) return;
    const timer = setTimeout(() => {
      leaving.set(
        withTiming(1, { duration: LEAVE_MS, easing: Easing.in(Easing.quad) }, (finished) => {
          "worklet";
          if (finished === true) scheduleOnRN(onDone);
        })
      );
    }, QUIET_MS);
    return () => clearTimeout(timer);
  }, [canLeave, leaving, onDone]);

  const sheet = useAnimatedStyle(() => ({ opacity: 1 - leaving.get() }));
  const field = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 + 0.35 * leaving.get() }],
  }));

  return (
    <Animated.View
      accessible
      accessibilityLabel="Cadence is opening"
      accessibilityViewIsModal
      style={[
        StyleSheet.absoluteFill,
        { zIndex: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.page },
        sheet,
      ]}
    >
      <StatusBar style={c.statusBar} />
      <Animated.View style={field}>
        <Canvas style={{ width, height }}>
          <Path path={path} color={c.text} />
        </Canvas>
      </Animated.View>
    </Animated.View>
  );
}
