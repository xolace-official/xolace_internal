import type { JSX, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { tick } from "@/lib/haptics";

import { fonts, usePageColors } from "./theme";
import { Tick } from "./tick";

/** The height of a row with no second line, for opening a long list at what's chosen. */
export const SELECT_ROW_HEIGHT = 56;

export type SelectOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
  /** A picture before the words, e.g. a person's circle. */
  leading?: ReactNode;
};

/**
 * Choices as a plain list, one per row with a tick: the way the whole app asks you to pick. One
 * choice (`SelectList`) or several (`isMulti`: the rows are checkboxes).
 */
export function SelectList<T extends string>({
  label,
  options,
  selected,
  onPick,
  isMulti = false,
}: {
  /** What's being chosen, for screen readers. */
  label: string;
  options: readonly SelectOption<T>[];
  selected: readonly T[];
  onPick: (value: T) => void;
  isMulti?: boolean;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View
      accessibilityRole={isMulti ? undefined : "radiogroup"}
      accessibilityLabel={isMulti ? undefined : label}
    >
      {options.map((option, i) => {
        const isOn = selected.includes(option.value);
        return (
          <Pressable
            key={option.value}
            accessibilityRole={isMulti ? "checkbox" : "radio"}
            accessibilityState={{ checked: isOn }}
            aria-checked={isOn}
            accessibilityLabel={[option.label, option.description].filter(Boolean).join(", ")}
            onPress={() => {
              tick();
              onPick(option.value);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            {option.leading}
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                minHeight: SELECT_ROW_HEIGHT,
                paddingVertical: 8,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: c.hairline,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: c.text }}
                >
                  {option.label}
                </Text>
                {option.description !== undefined ? (
                  <Text
                    numberOfLines={2}
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: 14,
                      lineHeight: 19,
                      color: c.muted,
                    }}
                  >
                    {option.description}
                  </Text>
                ) : null}
              </View>
              <Tick isOn={isOn} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
