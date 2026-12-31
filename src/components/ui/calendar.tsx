import { useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { addDays, endOfDayGmt, longDay, MONTH_NAMES, toDateOnly } from "@convex/lib/dates";

import { tick } from "@/lib/haptics";
import { useNow } from "@/lib/use-now";

import { Sym, symbols } from "./sym";
import { fonts, usePageColors } from "./theme";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKS = 6;
const CELL = 46;

/** The Monday-first weeks that hold a month ("YYYY-MM"); null where it's another month's day. */
export function monthGrid(month: string): (string | null)[] {
  const first = `${month}-01`;
  const weekday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: WEEKS * 7 }, (_, i) => {
    const date = addDays(first, i - weekday);
    return date !== null && date.startsWith(month) ? date : null;
  });
}

/** "2026-12" and 1 → "2027-01". */
export function moveMonth(month: string, by: number): string {
  const [year, at] = month.split("-").map(Number);
  return new Date(Date.UTC(year, at - 1 + by, 1)).toISOString().slice(0, 7);
}

/**
 * A month to pick a day from, as wide as what it sits in: the phones' own calendars keep a width of
 * theirs and sit off to one side. Dates are "YYYY-MM-DD". Always six weeks tall, so changing month
 * never moves what's under it.
 */
export function Calendar({
  value,
  onChange,
  minimumDate,
  maximumDate,
}: {
  value: string;
  onChange: (date: string) => void;
  minimumDate?: string;
  maximumDate?: string;
}): JSX.Element {
  const c = usePageColors();
  const today = toDateOnly(useNow());
  const [month, setMonth] = useState(value.slice(0, 7));
  const [year, at] = month.split("-").map(Number);
  const isOut = (date: string) =>
    (minimumDate !== undefined && date < minimumDate) ||
    (maximumDate !== undefined && date > maximumDate);
  const arrow = (by: 1 | -1) => {
    const isOff =
      by === 1
        ? maximumDate !== undefined && month >= maximumDate.slice(0, 7)
        : minimumDate !== undefined && month <= minimumDate.slice(0, 7);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={by === 1 ? "Next month" : "Last month"}
        accessibilityState={{ disabled: isOff }}
        disabled={isOff}
        onPress={() => {
          tick();
          setMonth(moveMonth(month, by));
        }}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.panelHigh,
          opacity: isOff ? 0.35 : pressed ? 0.6 : 1,
        })}
      >
        <Sym
          symbol={by === 1 ? symbols.forward : symbols.back}
          size={16}
          color={c.text}
          weight="semibold"
        />
      </Pressable>
    );
  };
  const days = monthGrid(month);

  return (
    <View style={{ width: "100%", gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 8 }}>
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={{
            flex: 1,
            fontFamily: fonts.bold,
            fontSize: 19,
            letterSpacing: -0.3,
            color: c.text,
          }}
        >
          {MONTH_NAMES.long[at - 1]} {year}
        </Text>
        {arrow(-1)}
        {arrow(1)}
      </View>
      <View
        style={{ flexDirection: "row" }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {WEEKDAYS.map((day) => (
          <Text
            key={day}
            maxFontSizeMultiplier={1.2}
            style={{
              flex: 1,
              textAlign: "center",
              fontFamily: fonts.medium,
              fontSize: 13,
              color: c.muted,
            }}
          >
            {day}
          </Text>
        ))}
      </View>
      <View>
        {Array.from({ length: WEEKS }, (_, week) => (
          <View key={week} style={{ flexDirection: "row", height: CELL }}>
            {days.slice(week * 7, week * 7 + 7).map((date, i) => {
              if (date === null) return <View key={i} style={{ flex: 1 }} />;
              const isOn = date === value;
              const isOff = isOut(date);
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={longDay(endOfDayGmt(date) ?? 0)}
                  accessibilityState={{ selected: isOn, disabled: isOff }}
                  disabled={isOff}
                  onPress={() => {
                    tick();
                    onChange(date);
                  }}
                  style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
                >
                  {({ pressed }) => (
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: isOn ? c.text : pressed ? c.panelHigh : undefined,
                        borderWidth: date === today && !isOn ? 1.5 : 0,
                        borderColor: c.text,
                      }}
                    >
                      <Text
                        maxFontSizeMultiplier={1.2}
                        style={{
                          fontFamily: isOn || date === today ? fonts.bold : fonts.medium,
                          fontSize: 17,
                          color: isOn ? c.page : c.text,
                          opacity: isOff ? 0.28 : 1,
                        }}
                      >
                        {Number(date.slice(8))}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}
