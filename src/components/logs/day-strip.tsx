import { useRef, type ComponentRef, type JSX } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { PAGE_GUTTER } from "@/components/ui/page";
import { fonts, usePageColors } from "@/components/ui/theme";
import { tick } from "@/lib/haptics";

import { dayParts, MARK_WORDS, spokenDay, type DayMark } from "./log-days";

const GAP = 6;
/** Days in view; earlier ones are a swipe away. */
const IN_VIEW = 7;

/**
 * The days to pick from, today last: seven in view, earlier ones a swipe back. The dot is how your
 * own day went (solid: logged, red: missed); the picked day is filled.
 */
export function DayStrip({
  days,
  marks,
  picked,
  today,
  width,
  onPick,
}: {
  /** Oldest first, "YYYY-MM-DD". */
  days: readonly string[];
  marks: readonly DayMark[];
  picked: string;
  today: string;
  /** The page column's width. */
  width: number;
  onPick: (date: string) => void;
}): JSX.Element {
  const c = usePageColors();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const cell = (width - GAP * (IN_VIEW - 1)) / IN_VIEW;
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      // Opens on today, at the end.
      onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
      style={{ marginHorizontal: -PAGE_GUTTER, flexGrow: 0 }}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: PAGE_GUTTER }}
    >
      {days.map((date, i) => {
        const { day, short } = dayParts(date);
        const isPicked = date === picked;
        const mark = marks[i];
        const ink = isPicked ? c.page : c.text;
        return (
          <Pressable
            key={date}
            accessibilityRole="button"
            accessibilityState={{ selected: isPicked }}
            accessibilityLabel={`${date === today ? "Today, " : ""}${spokenDay(date)}. You: ${MARK_WORDS[mark].toLowerCase()}`}
            onPress={() => {
              tick();
              onPick(date);
            }}
            style={({ pressed }) => ({
              width: cell,
              height: 76,
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
              borderRadius: 16,
              borderCurve: "continuous",
              backgroundColor: isPicked ? c.text : c.panel,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}
          >
            <Text
              allowFontScaling={false}
              style={{
                fontFamily: fonts.semibold,
                fontSize: 12,
                color: isPicked ? c.page : c.muted,
              }}
            >
              {short}
            </Text>
            <Text
              allowFontScaling={false}
              style={{ fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: ink }}
            >
              {day}
            </Text>
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor:
                  mark === "logged" ? ink : mark === "missed" ? c.danger : "transparent",
              }}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
