import type { JSX, ReactNode } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Sym, symbols } from "@/components/ui/sym";
import { useChatColors } from "@/components/ui/theme";
import { tick } from "@/lib/haptics";

/** How far a message has to be pulled before letting go answers it, and how far it goes. */
const ENOUGH = 56;
const MOST = 84;

/** Pull a message to the right to answer it. The phone ticks once it's far enough. */
export function SwipeReply({
  isOff,
  onReply,
  children,
}: {
  isOff: boolean;
  onReply: () => void;
  children: ReactNode;
}): JSX.Element {
  const { theirs } = useChatColors();
  const pulled = useSharedValue(0);
  const isEnough = useSharedValue(false);
  const pan = Gesture.Pan()
    .enabled(!isOff)
    // Sideways only: up and down is the chat scrolling.
    .activeOffsetX(14)
    .failOffsetX(-10)
    .failOffsetY([-12, 12])
    .onUpdate(({ translationX }) => {
      const x = Math.max(0, translationX);
      // It follows the finger, then drags.
      pulled.set(x < ENOUGH ? x : Math.min(MOST, ENOUGH + (x - ENOUGH) * 0.3));
      const enough = x >= ENOUGH;
      if (enough && !isEnough.get()) scheduleOnRN(tick);
      isEnough.set(enough);
    })
    .onEnd((_, didSucceed) => {
      if (didSucceed && isEnough.get()) scheduleOnRN(onReply);
    })
    .onFinalize(() => {
      isEnough.set(false);
      pulled.set(withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) }));
    });
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: pulled.get() }] }));
  const arrow = useAnimatedStyle(() => {
    const share = Math.min(1, pulled.get() / ENOUGH);
    return { opacity: share, transform: [{ scale: 0.5 + 0.5 * share }] };
  });
  return (
    <GestureDetector gesture={pan}>
      <View>
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            { position: "absolute", left: 6, top: 0, bottom: 0, justifyContent: "center" },
            arrow,
          ]}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theirs.fill,
            }}
          >
            <Sym symbol={symbols.reply} size={18} color={theirs.ink} />
          </View>
        </Animated.View>
        <Animated.View style={move}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}
