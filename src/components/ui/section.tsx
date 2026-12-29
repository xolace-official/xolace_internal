import { useState, type JSX, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { Avatar } from "@/components/people/avatar";

import { fonts, usePageColors } from "./theme";

/** A heading on the page, with a quiet word on its right (a count), then what's under it. */
export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
        <Text
          accessibilityRole="header"
          style={{ flex: 1, fontFamily: fonts.bold, fontSize: 19, color: c.text }}
        >
          {title}
        </Text>
        {aside !== undefined ? (
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>{aside}</Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** One plain line of facts: its name on the left, what it is on the right. */
export function Fact({
  label,
  value,
  person,
  isFirst = false,
  isLate = false,
  onPress,
  hint,
  children,
}: {
  label: string;
  /** The words on the right (also what a screen reader hears). */
  value: string;
  /** Puts the person's initials before their name. */
  person?: boolean;
  isFirst?: boolean;
  isLate?: boolean;
  onPress?: () => void;
  hint?: string;
  /** Drawn in place of the words, e.g. a progress bar. */
  children?: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  return (
    <Pressable
      accessible
      disabled={onPress === undefined}
      accessibilityRole={onPress !== undefined ? "button" : undefined}
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 54,
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        paddingVertical: 10,
        borderTopWidth: isFirst ? 0 : 1,
        borderTopColor: c.hairline,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: c.muted }}>{label}</Text>
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 8,
        }}
      >
        {children ?? (
          <>
            {person === true ? <Avatar size={28} name={value} /> : null}
            <Text
              numberOfLines={2}
              style={{
                flexShrink: 1,
                textAlign: "right",
                fontFamily: fonts.semibold,
                fontSize: 16,
                color: isLate ? c.danger : c.text,
              }}
            >
              {value}
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

/** Longer than this, words are cut to a few lines until "Read more". */
const LONG = 200;

/** Someone's words, cut short when there are many. */
export function LongText({ text }: { text: string }): JSX.Element {
  const c = usePageColors();
  const [isOpen, setIsOpen] = useState(false);
  const isLong = text.length > LONG || text.split("\n").length > 5;
  return (
    <View style={{ gap: 6 }}>
      <Text
        selectable
        numberOfLines={isLong && !isOpen ? 4 : undefined}
        style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: c.text }}
      >
        {text}
      </Text>
      {isLong ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => setIsOpen((open) => !open)}
          className="self-start active:opacity-60"
        >
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.text }}>
            {isOpen ? "Read less" : "Read more"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
