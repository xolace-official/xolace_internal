import type { JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { calendarDaysBetween, toDateOnly } from "@convex/lib/dates";
import type { TaskView } from "@convex/lib/views";

import { Avatar } from "@/components/people/avatar";
import { colors, fonts, usePageColors } from "@/components/ui/theme";
import { tick } from "@/lib/haptics";

import { plural } from "./board-stats";

const DAY_MS = 24 * 60 * 60 * 1000;
/** People shown on a day before the rest become "+2". */
const SHOWN = 2;

/** Today and the next six days (GMT, like every deadline), with who has something due on each. */
function weekOf(tasks: readonly TaskView[], now: number) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now + i * DAY_MS);
    const due = tasks.filter(
      (task) => task.deadline !== undefined && calendarDaysBetween(now, task.deadline) === i
    );
    const people = new Map<string, string>();
    for (const task of due) if (task.owner) people.set(task.owner._id, task.owner.name);
    return {
      key: i,
      date: toDateOnly(date.getTime()),
      isToday: i === 0,
      letter: date.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" }),
      day: date.getUTCDate(),
      spoken: date.toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        timeZone: "UTC",
      }),
      count: due.length,
      people: [...people],
    };
  });
}

/** The week at the top of the Board: seven days, each with the people who have work due. A day opens
 * what's due on it. */
export function WeekStrip({
  tasks,
  now,
  onPick,
}: {
  /** The tasks due in the next 7 days. */
  tasks: readonly TaskView[];
  now: number;
  /** The day tapped, "YYYY-MM-DD". */
  onPick: (date: string) => void;
}): JSX.Element {
  const c = usePageColors();
  const week = weekOf(tasks, now);
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      {week.map((day) => (
        <Pressable
          key={day.key}
          accessibilityRole="button"
          accessibilityLabel={`${day.isToday ? "Today" : day.spoken}, ${
            day.count === 0 ? "nothing due" : `${plural(day.count, "task")} due`
          }`}
          onPress={() => {
            tick();
            onPick(day.date);
          }}
          style={({ pressed }) => ({
            transform: [{ scale: pressed ? 0.94 : 1 }],
            flex: 1,
            height: 152,
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 12,
            paddingBottom: 8,
            borderRadius: 18,
            borderCurve: "continuous",
            backgroundColor: day.isToday ? c.onPrimary : c.onPrimaryPanel,
          })}
        >
          <View style={{ alignItems: "center" }}>
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              style={{
                fontFamily: fonts.semibold,
                fontSize: 12,
                color: day.isToday ? c.primary : c.onPrimaryMuted,
              }}
            >
              {day.letter}
            </Text>
            <Text
              allowFontScaling={false}
              style={{
                fontFamily: fonts.extraBold,
                fontSize: 19,
                lineHeight: 25,
                color: day.isToday ? colors.ink : c.onPrimary,
              }}
            >
              {day.day}
            </Text>
          </View>
          <View style={{ alignItems: "center", gap: 4 }}>
            {day.people.length > SHOWN ? (
              <Text
                allowFontScaling={false}
                style={{
                  fontFamily: fonts.bold,
                  fontSize: 12,
                  color: day.isToday ? colors.ink : c.onPrimary,
                }}
              >
                +{day.people.length - (SHOWN - 1)}
              </Text>
            ) : null}
            {day.people
              .slice(0, day.people.length > SHOWN ? SHOWN - 1 : SHOWN)
              .map(([id, name]) => (
                <Avatar
                  key={id}
                  size={32}
                  name={name}
                  tone={day.isToday ? "primary" : "onPrimary"}
                />
              ))}
          </View>
        </Pressable>
      ))}
    </View>
  );
}
