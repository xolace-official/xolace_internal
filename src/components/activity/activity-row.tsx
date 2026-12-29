import type { JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { Avatar } from "@/components/people/avatar";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import { describeActivity, entryTarget, timeShort, type ActivityItem } from "./describe";

/**
 * One activity entry: who (a clock for Cadence itself), the sentence, when on the right, and
 * anything they wrote under it. On a task page the task is "it"; in the team's activity it's
 * named and the row opens it.
 */
export function ActivityRow({
  item,
  inTask,
  isFirst = false,
  now,
  onPress,
}: {
  item: ActivityItem;
  inTask: boolean;
  isFirst?: boolean;
  now: number;
  onPress?: () => void;
}): JSX.Element {
  const c = usePageColors();
  const { who, what, quote, tone } = describeActivity(item, { inTask, now });
  const when = timeShort(item.timestamp, now);

  return (
    <Pressable
      disabled={onPress === undefined}
      onPress={onPress}
      accessibilityRole={onPress !== undefined ? "button" : undefined}
      accessibilityLabel={`${who} ${what}, ${when}.${quote !== undefined ? ` “${quote}”` : ""}`}
      accessibilityHint={
        onPress === undefined ? undefined : `Opens the ${entryTarget(item)?.kind ?? "task"}`
      }
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 14,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ paddingTop: 14 }}>
        {item.actor !== null ? (
          <Avatar size={42} name={item.actor.name} />
        ) : (
          <Avatar size={42} symbol={symbols.system} />
        )}
      </View>
      <View
        style={{
          flex: 1,
          minHeight: 70,
          justifyContent: "center",
          gap: 6,
          paddingVertical: 14,
          borderTopWidth: isFirst ? 0 : 1,
          borderTopColor: c.hairline,
        }}
      >
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Text
            maxFontSizeMultiplier={1.4}
            style={{
              flex: 1,
              fontFamily: fonts.medium,
              fontSize: 16,
              lineHeight: 22,
              color: c.text,
            }}
          >
            <Text style={{ fontFamily: fonts.bold }}>{who}</Text> {what}
          </Text>
          <Text
            maxFontSizeMultiplier={1.3}
            style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 22, color: c.muted }}
          >
            {when}
          </Text>
        </View>
        {quote !== undefined ? (
          <Text
            selectable={inTask}
            numberOfLines={inTask ? undefined : 2}
            maxFontSizeMultiplier={1.4}
            style={{
              fontFamily: fonts.medium,
              fontSize: 15,
              lineHeight: 21,
              color: tone === "comment" ? c.text : c.muted,
            }}
          >
            {quote}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
