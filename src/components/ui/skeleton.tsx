import { useEffect, type JSX, type ReactNode } from "react";
import { View, type DimensionValue } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { usePageColors } from "./theme";

/** Shown only if loading takes longer than this, so a quick page never flashes. */
const WAIT_MS = 120;

/**
 * The shape of what's loading, breathing softly until it arrives (still with Reduce Motion).
 * Screen readers hear "Loading".
 */
export function Skeleton({
  children,
  gap = 0,
}: {
  children: ReactNode;
  gap?: number;
}): JSX.Element {
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(0);
  const breath = useSharedValue(1);
  useEffect(() => {
    shown.set(withDelay(WAIT_MS, withTiming(1, { duration: 180 })));
    if (!reduceMotion) breath.set(withRepeat(withTiming(0.6, { duration: 850 }), -1, true));
    return () => {
      cancelAnimation(shown);
      cancelAnimation(breath);
    };
  }, [breath, reduceMotion, shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.get() * breath.get() }));
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={[{ gap }, style]}
    >
      {children}
    </Animated.View>
  );
}

/** One grey shape: a line of words, a picture, a button. */
export function Bone({
  width,
  height,
  radius = height / 2,
}: {
  width: DimensionValue;
  height: number;
  radius?: number;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius,
        borderCurve: "continuous",
        backgroundColor: c.panelHigh,
      }}
    />
  );
}

const WIDTHS: DimensionValue[] = ["62%", "48%", "70%", "54%", "66%"];

/** Rows as in `LineList`: a picture, a title, a quieter line. */
export function RowBones({ rows }: { rows: number }): JSX.Element {
  return (
    <View>
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          style={{ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 14 }}
        >
          <Bone width={46} height={46} />
          <View style={{ flex: 1, gap: 9 }}>
            <Bone width={WIDTHS[i % WIDTHS.length]} height={14} />
            <Bone width="36%" height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A list on its way. */
export function ListSkeleton({ rows = 5 }: { rows?: number }): JSX.Element {
  return (
    <Skeleton>
      <RowBones rows={rows} />
    </Skeleton>
  );
}

/** A page about one thing on its way: its title, its facts, then a list. */
export function DetailSkeleton(): JSX.Element {
  return (
    <Skeleton gap={30}>
      <View style={{ gap: 12, paddingTop: 8 }}>
        <Bone width="74%" height={28} radius={10} />
        <Bone width="42%" height={14} />
      </View>
      <View>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={{
              minHeight: 54,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Bone width={72} height={13} />
            <Bone width={i % 2 === 0 ? 120 : 88} height={13} />
          </View>
        ))}
      </View>
      <RowBones rows={3} />
    </Skeleton>
  );
}

/** A form on its way: its questions, each over its line. */
export function FormSkeleton(): JSX.Element {
  return (
    <Skeleton gap={30}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={{ gap: 18 }}>
          <Bone width={110} height={12} />
          <Bone width={WIDTHS[i]} height={16} />
          <Bone width="100%" height={2} />
        </View>
      ))}
    </Skeleton>
  );
}
