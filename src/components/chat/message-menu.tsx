import { BlurView } from "expo-blur";
import { useEffect, useRef, type JSX, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { REACTIONS, type Reaction } from "@convex/lib/validators";

import { MenuRow } from "@/components/ui/popup-menu";
import { symbols, type SymbolSpec } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { REACTION_LABELS } from "@/constants/labels";
import { tick } from "@/lib/haptics";
import { useReduceTransparency } from "@/lib/use-reduce-transparency";

export type MenuChoice =
  "reply" | "thread" | "edit" | "task" | "point" | "pin" | "endPoll" | "retry" | "delete";

const ROWS: Record<MenuChoice, { label: string; symbol: SymbolSpec; isDanger?: boolean }> = {
  retry: { label: "Try again", symbol: symbols.reply },
  reply: { label: "Reply", symbol: symbols.reply },
  thread: { label: "Reply in a thread", symbol: symbols.thread },
  edit: { label: "Edit", symbol: symbols.write },
  task: { label: "Make it a task", symbol: symbols.tabTasks },
  point: { label: "Bring up next time", symbol: symbols.notes },
  pin: { label: "Pin", symbol: symbols.pin },
  endPoll: { label: "End the poll", symbol: symbols.poll },
  delete: { label: "Delete", symbol: symbols.trash, isDanger: true },
};

/** Where the message is on the screen: its whole row, as wide as the chat. */
export type Anchor = { x: number; y: number; width: number; height: number };

const EMOJI = 56;
const GAP = 8;
const ROW = 48;
const MENU = 250;
/** However long the message is, this much of the menu always shows. */
const LEAST_MENU = 200;

/**
 * What you can do with a message, as in WhatsApp: hold it and it lifts off the page, with the
 * reactions over it and the rest under it. The message starts where it was and moves only as far as
 * it has to for all of it to fit.
 */
export function MessageMenu({
  anchor,
  isMine,
  mine,
  choices,
  isPinned,
  canReact,
  note,
  preview,
  onReact,
  onChoose,
  onClose,
}: {
  anchor: Anchor;
  isMine: boolean;
  /** Your reaction on it so far. */
  mine: Reaction | undefined;
  choices: readonly MenuChoice[];
  isPinned: boolean;
  canReact: boolean;
  /** Who has read it, or why it didn't go. */
  note: string | null;
  /** The message again, to lift. */
  preview: ReactNode;
  onReact: (as: Reaction) => void;
  /** Called once the menu has gone, so it may open a card. */
  onChoose: (choice: MenuChoice) => void;
  onClose: () => void;
}): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const reduceTransparency = useReduceTransparency();
  const shown = useSharedValue(0);
  const next = useRef<(() => void) | undefined>(undefined);
  const isClosing = useRef(false);

  useEffect(() => {
    shown.set(withTiming(1, { duration: 240, easing: Easing.bezier(0.22, 0.8, 0.3, 1) }));
  }, [shown]);

  const finish = () => {
    onClose();
    // iOS won't open a card in the moment another one closes.
    if (next.current !== undefined) setTimeout(next.current, 60);
  };
  const close = (then?: () => void) => {
    if (isClosing.current) return;
    isClosing.current = true;
    next.current = then;
    shown.set(
      withTiming(0, { duration: 150, easing: Easing.out(Easing.quad) }, () => {
        scheduleOnRN(finish);
      })
    );
  };

  const top = insets.top + GAP;
  const bottom = height - insets.bottom - GAP;
  const over = canReact ? EMOJI + GAP : 0;
  const menu = choices.length * ROW + 12 + (note === null ? 0 : 40);
  const room = bottom - top - over - GAP;
  // A long message is cut rather than pushing its menu off the screen.
  const messageHeight = Math.min(anchor.height, Math.max(60, room - Math.min(menu, LEAST_MENU)));
  const menuHeight = Math.min(menu, room - messageHeight);
  const needed = over + messageHeight + GAP + menuHeight;
  const at = Math.min(Math.max(top, anchor.y - over), bottom - needed);
  const moved = anchor.y - (at + over);

  const fade = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: reduceMotion ? 0 : moved * (1 - shown.get()) }],
  }));
  const pop = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: reduceMotion ? 1 : 0.7 + 0.3 * shown.get() }],
  }));
  const side = isMine ? { right: width - anchor.x - anchor.width + 10 } : { left: anchor.x + 10 };
  const card = {
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: c.hairline,
    backgroundColor: c.scheme === "dark" ? c.panelRaised : c.page,
    boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
  } as const;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => close()}
    >
      <Animated.View style={[{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }, fade]}>
        {reduceTransparency ? null : (
          <BlurView
            intensity={28}
            tint={c.scheme}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close the menu"
          onPress={() => close()}
          style={{
            flex: 1,
            backgroundColor: reduceTransparency ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.25)",
          }}
        />
      </Animated.View>
      <View
        accessibilityViewIsModal
        pointerEvents="box-none"
        style={{ position: "absolute", top: at, left: 0, right: 0, height: needed }}
      >
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            {
              position: "absolute",
              top: over,
              left: anchor.x,
              width: anchor.width,
              // As in its row (room.tsx).
              paddingHorizontal: 10,
              maxHeight: messageHeight,
              overflow: "hidden",
            },
            lift,
          ]}
        >
          {preview}
        </Animated.View>
        {canReact ? (
          <Animated.View
            style={[
              {
                position: "absolute",
                top: 0,
                height: EMOJI,
                flexDirection: "row",
                alignItems: "center",
                borderRadius: EMOJI / 2,
                paddingHorizontal: 6,
                transformOrigin: isMine ? "right bottom" : "left bottom",
              },
              side,
              card,
              pop,
            ]}
          >
            {REACTIONS.map((as) => (
              <Pressable
                key={as}
                accessibilityRole="button"
                accessibilityLabel={REACTION_LABELS[as].label}
                accessibilityState={{ selected: as === mine }}
                onPress={() => {
                  tick();
                  onReact(as);
                  close();
                }}
                style={({ pressed }) => ({
                  width: 46,
                  height: 46,
                  borderRadius: 23,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: as === mine ? c.panelHigh : "transparent",
                  transform: [{ scale: pressed ? 1.2 : 1 }],
                })}
              >
                <Text allowFontScaling={false} style={{ fontSize: 26 }}>
                  {REACTION_LABELS[as].emoji}
                </Text>
              </Pressable>
            ))}
          </Animated.View>
        ) : null}
        <Animated.View
          style={[
            {
              position: "absolute",
              top: over + messageHeight + GAP,
              width: MENU,
              maxHeight: menuHeight,
              overflow: "hidden",
              borderRadius: 18,
              transformOrigin: isMine ? "right top" : "left top",
            },
            side,
            card,
            pop,
          ]}
        >
          <ScrollView bounces={false} contentContainerStyle={{ paddingVertical: 6 }}>
            {note === null ? null : (
              <Text
                numberOfLines={2}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 8,
                  fontFamily: fonts.medium,
                  fontSize: 14,
                  color: c.muted,
                }}
              >
                {note}
              </Text>
            )}
            {choices.map((choice) => (
              <MenuRow
                key={choice}
                label={choice === "pin" && isPinned ? "Unpin" : ROWS[choice].label}
                symbol={choice === "pin" && isPinned ? symbols.unpin : ROWS[choice].symbol}
                isDanger={ROWS[choice].isDanger}
                onPress={() => close(() => onChoose(choice))}
              />
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
