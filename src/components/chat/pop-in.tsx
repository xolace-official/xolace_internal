import { useEffect, useState, type JSX, type ReactNode } from "react";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

/**
 * A message that has just come springs up out of its own corner with a small bounce (the team's
 * pick: Pop): the right one for yours, the left for anyone else's.
 */
export function PopIn({
  arrives,
  isMine,
  children,
}: {
  /** Asked once, as it's first drawn. */
  arrives: () => boolean;
  isMine: boolean;
  children: ReactNode;
}): JSX.Element {
  const [isNew] = useState(arrives);
  const isStill = useReducedMotion() || !isNew;
  const come = useSharedValue(isStill ? 1 : 0);
  useEffect(() => {
    if (!isStill) {
      // Goes a little past 1 before it settles: that's the bounce.
      come.set(withTiming(1, { duration: 340, easing: Easing.bezier(0.34, 1.5, 0.64, 1) }));
    }
  }, [come, isStill]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, come.get()),
    transform: [{ translateY: 14 * (1 - come.get()) }, { scale: 0.6 + 0.4 * come.get() }],
  }));
  return (
    <Animated.View style={[{ transformOrigin: isMine ? "100% 100%" : "0% 100%" }, style]}>
      {children}
    </Animated.View>
  );
}
