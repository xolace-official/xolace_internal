import type { JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { tick } from "@/lib/haptics";

import { PAGE_GUTTER } from "./page";
import { fonts, usePageColors } from "./theme";

export type TabOption<T extends string> = { value: T; label: string; count?: number };

/** A page's parts side by side, the open one in bold over a line, with how many each holds. */
export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        gap: 26,
        marginHorizontal: -PAGE_GUTTER,
        paddingHorizontal: PAGE_GUTTER,
        borderBottomWidth: 1,
        borderBottomColor: c.hairline,
      }}
    >
      {options.map((option) => {
        const isOpen = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: isOpen }}
            accessibilityLabel={
              option.count === undefined ? option.label : `${option.label}, ${option.count}`
            }
            onPress={() => {
              if (isOpen) return;
              tick();
              onChange(option.value);
            }}
            hitSlop={{ left: 8, right: 8 }}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <View style={{ height: 44, flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text
                maxFontSizeMultiplier={1.2}
                style={{
                  fontFamily: isOpen ? fonts.bold : fonts.medium,
                  fontSize: 16,
                  color: isOpen ? c.text : c.muted,
                }}
              >
                {option.label}
              </Text>
              {option.count !== undefined && option.count > 0 ? (
                <Text
                  maxFontSizeMultiplier={1.2}
                  style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.muted }}
                >
                  {option.count}
                </Text>
              ) : null}
            </View>
            <View
              style={{
                height: 3,
                borderRadius: 3,
                backgroundColor: isOpen ? c.text : "transparent",
              }}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
