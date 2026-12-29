import { useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { PillButton } from "@/components/ui/pill-button";
import { fonts, usePageColors } from "@/components/ui/theme";
import { button } from "@/constants/theme";
import { tick } from "@/lib/haptics";

import { clock } from "./rules";

/** "00:00" … "23:00". */
const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);
const HALF = 12;
const ACROSS = 4;

/**
 * A team time, on the hour (one hourly job sends the summary and the reminder): half the day at a
 * time, four across, opened at the half with the one chosen.
 */
export function HourPicker({
  value,
  onChange,
  label,
}: {
  /** "HH:00". */
  value: string;
  onChange: (value: string) => void;
  /** What the time is for, for screen readers (e.g. "Morning summary time"). */
  label: string;
}): JSX.Element {
  const c = usePageColors();
  const [isLater, setIsLater] = useState(HOURS.indexOf(value) >= HALF);
  const hours = isLater ? HOURS.slice(HALF) : HOURS.slice(0, HALF);
  const rows = Array.from({ length: HALF / ACROSS }, (_, r) =>
    hours.slice(r * ACROSS, (r + 1) * ACROSS)
  );
  return (
    <View style={{ gap: 10, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: 8 }}>
        {rows.map((row) => (
          <View key={row[0]} style={{ flexDirection: "row", gap: 8 }}>
            {row.map((hour) => {
              const isOn = hour === value;
              return (
                <Pressable
                  key={hour}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isOn }}
                  aria-checked={isOn}
                  accessibilityLabel={clock(hour)}
                  onPress={() => {
                    tick();
                    onChange(hour);
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    height: button.small + 4,
                    borderRadius: 14,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isOn ? c.text : c.panelHigh,
                    opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={{
                      fontFamily: fonts.semibold,
                      fontSize: 15,
                      color: isOn ? c.page : c.text,
                    }}
                  >
                    {clock(hour).replace(":00", "")}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <PillButton
        label={isLater ? "Earlier in the day" : "Later in the day"}
        variant="secondary"
        onPress={() => setIsLater((later) => !later)}
      />
    </View>
  );
}
