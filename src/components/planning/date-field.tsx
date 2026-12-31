import { useState, type JSX } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { endOfDayGmt, formatDeadline, toDateOnly } from "@convex/lib/dates";

import { Calendar } from "@/components/ui/calendar";
import { PillButton } from "@/components/ui/pill-button";
import { Sheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useNow } from "@/lib/use-now";

import { FieldFrame } from "./field";

export type DateFieldProps = {
  label: string;
  /** "YYYY-MM-DD", or "" when no date is chosen yet. */
  value: string;
  onChange: (value: string) => void;
  /** Earliest / latest selectable date, "YYYY-MM-DD". */
  minimumDate?: string;
  maximumDate?: string;
  hint?: string;
  /** Shown but not changeable (the hint should say why). */
  isDisabled?: boolean;
  /**
   * Opens the calendar right under the field instead of in a sheet of its own. For a field that's
   * already inside a Sheet (e.g. asking for more time): a sheet opened from a sheet sits badly.
   */
  inline?: boolean;
};

/**
 * A date picked from a calendar: tapping the field opens it, and nothing changes until Done
 * (closing it keeps the old date).
 */
export function DateField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  hint,
  isDisabled = false,
  inline = false,
}: DateFieldProps): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const today = toDateOnly(useNow());
  const [draft, setDraft] = useState<string | null>(null);
  const words = value === "" ? null : formatDeadline(endOfDayGmt(value) ?? 0);

  function open() {
    // The keyboard (e.g. from a note typed above) would otherwise cover the calendar.
    Keyboard.dismiss();
    if (value !== "") setDraft(value);
    else if (maximumDate !== undefined && today > maximumDate) setDraft(maximumDate);
    else if (minimumDate !== undefined && today < minimumDate) setDraft(minimumDate);
    else setDraft(today);
  }

  const calendar =
    draft === null ? null : (
      <Calendar
        value={draft}
        onChange={setDraft}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
      />
    );

  return (
    <View className="gap-1.5">
      <FieldFrame label={label} hint={hint}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${words ?? "not set"}`}
          accessibilityState={{ disabled: isDisabled }}
          disabled={isDisabled}
          onPress={open}
          className="min-h-11 justify-center pb-2 pt-1.5 active:opacity-70 disabled:opacity-60"
        >
          <Text
            style={{
              fontFamily: fonts.medium,
              fontSize: 18,
              color: words === null ? c.placeholder : c.text,
            }}
          >
            {words ?? "Pick a date"}
          </Text>
        </Pressable>
      </FieldFrame>

      {draft !== null && inline ? (
        <View className="gap-3 rounded-2xl border border-border bg-surface px-2 pb-3 pt-3">
          <View
            style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 10 }}
          >
            <InlineButton label="Cancel" onPress={() => setDraft(null)} />
            <InlineButton
              label="Done"
              isMain
              onPress={() => {
                onChange(draft);
                setDraft(null);
              }}
            />
          </View>
          {calendar}
        </View>
      ) : null}
      {draft !== null && !inline ? (
        <Sheet onClose={() => setDraft(null)}>
          {({ close }) => (
            <View style={{ paddingBottom: insets.bottom + 12 }}>
              <SheetHeader title={label} />
              <View style={{ paddingHorizontal: 12 }}>{calendar}</View>
              <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
                <PillButton
                  label="Done"
                  onPress={() => {
                    onChange(draft);
                    close();
                  }}
                />
              </View>
            </View>
          )}
        </Sheet>
      ) : null}
    </View>
  );
}

function InlineButton({
  label,
  isMain = false,
  onPress,
}: {
  label: string;
  isMain?: boolean;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={10}
      onPress={onPress}
      className="active:opacity-60"
    >
      <Text style={{ fontFamily: isMain ? fonts.bold : fonts.medium, fontSize: 16, color: c.text }}>
        {label}
      </Text>
    </Pressable>
  );
}
