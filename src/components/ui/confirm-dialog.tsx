import { useEffect, type JSX } from "react";
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { FormError } from "@/components/planning/form-error";

import { PillButton } from "./pill-button";
import { fonts, usePageColors } from "./theme";
import { useSheetActions, type SheetAction } from "./use-sheet-actions";

/** Two short answers sit side by side; a longer yes gets a row of its own. */
const SHORT = 8;

/**
 * "Are you sure?": a small pop-up in the middle of the screen with the question, what will happen,
 * the yes and Not now. Only for yes-or-no: choosing and filling in happen in a `Sheet`. It closes
 * once the action is done; an error keeps it open with the message. Mount it to open it.
 */
export function ConfirmDialog({
  action,
  onClose,
}: {
  action: SheetAction;
  /** Once it's off the screen. `isDone`: they said yes and it worked. */
  onClose: (isDone: boolean) => void;
}): JSX.Element {
  const c = usePageColors();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(0);
  const title = action.confirm?.title ?? action.label;
  const message = action.confirm?.message ?? action.description;
  const yes = action.confirm?.label ?? action.label;

  useEffect(() => {
    shown.set(withTiming(1, { duration: 180 }));
    AccessibilityInfo.announceForAccessibility(title);
  }, [shown, title]);

  function leave(isDone: boolean) {
    shown.set(
      withTiming(0, { duration: 140 }, (finished) => {
        if (finished === true) scheduleOnRN(onClose, isDone);
      })
    );
  }
  const { busy, locked, error, run } = useSheetActions(() => leave(true));
  const cancel = () => {
    if (!locked) leave(false);
  };

  const dim = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const card = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: reduceMotion ? 1 : 0.94 + shown.get() * 0.06 }],
  }));

  const isShort = yes.length <= SHORT;
  const yesButton = (
    <PillButton
      label={yes}
      variant={action.destructive === true ? "danger" : "primary"}
      isLoading={busy}
      // Whatever comes next is the page's: this always closes once it's done.
      onPress={() => void run({ ...action, stayOpen: false })}
    />
  );
  const noButton = (
    <PillButton label="Not now" variant="secondary" isDisabled={locked} onPress={cancel} />
  );

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={cancel}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.dim, dim]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Not now"
          onPress={cancel}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <View style={styles.stage}>
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={cancel}
          style={[
            {
              width: Math.min(width - 56, 340),
              borderRadius: 26,
              borderCurve: "continuous",
              backgroundColor: c.panel,
              paddingHorizontal: 20,
              paddingTop: 26,
              paddingBottom: 20,
              gap: 20,
            },
            card,
          ]}
        >
          <View style={{ gap: 8 }}>
            <Text
              accessibilityRole="header"
              style={{
                textAlign: "center",
                fontFamily: fonts.bold,
                fontSize: 19,
                lineHeight: 25,
                color: c.text,
              }}
            >
              {title}
            </Text>
            {message !== undefined ? (
              <Text
                style={{
                  textAlign: "center",
                  fontFamily: fonts.medium,
                  fontSize: 15,
                  lineHeight: 22,
                  color: c.muted,
                }}
              >
                {message}
              </Text>
            ) : null}
          </View>
          <FormError message={error} />
          {isShort ? (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>{noButton}</View>
              <View style={{ flex: 1 }}>{yesButton}</View>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {yesButton}
              {noButton}
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // a scrim, not a page colour
  dim: { backgroundColor: "rgba(0,0,0,0.5)" },
  // Around the card, taps reach the dim underneath.
  stage: { flex: 1, alignItems: "center", justifyContent: "center", pointerEvents: "box-none" },
});
