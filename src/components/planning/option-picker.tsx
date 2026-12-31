import { useState, type JSX } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PillButton } from "@/components/ui/pill-button";
import { SelectList, type SelectOption } from "@/components/ui/select-list";
import { Sheet, SheetScrollView } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import { FieldFrame } from "./field";

export type PickerOption<T extends string> = SelectOption<T>;

type PickerProps<T extends string> = {
  /** Field label, also the sheet's title. */
  label: string;
  options: readonly PickerOption<T>[];
  /** Shown when nothing is chosen. */
  placeholder: string;
  hint?: string;
  isDisabled?: boolean;
  /** What the open list says when there's nothing in it (default "Nothing to choose yet."). */
  emptyMessage?: string;
};

/** A select in a form: tap the field, tap a row in the list that rises, done. */
export function OptionPicker<T extends string>({
  value,
  onChange,
  ...props
}: PickerProps<T> & { value: T | null; onChange: (value: T) => void }): JSX.Element {
  return (
    <PickerField
      {...props}
      selected={value === null ? [] : [value]}
      words={props.options.find((option) => option.value === value)?.label}
      onPick={onChange}
    />
  );
}

const ALL = "all";

/**
 * The same select for any number of choices: rows tick on and off, then Done. `all` adds a first row
 * that ticks every other one, e.g. "Everyone".
 */
export function MultiPicker<T extends string>({
  value,
  onChange,
  all,
  options,
  ...props
}: PickerProps<T> & {
  value: readonly T[];
  onChange: (value: T[]) => void;
  all?: Omit<PickerOption<string>, "value">;
}): JSX.Element {
  const chosen = options.filter((option) => value.includes(option.value));
  const hasAll = all !== undefined && options.length > 1;
  const isAll = hasAll && chosen.length === options.length;
  return (
    <PickerField<T | typeof ALL>
      {...props}
      options={hasAll ? [{ ...all, value: ALL }, ...options] : options}
      isMulti
      selected={isAll ? [ALL, ...value] : value}
      words={
        chosen.length === 0
          ? undefined
          : isAll
            ? all.label
            : chosen.length === 1
              ? chosen[0].label
              : `${chosen[0].label} +${chosen.length - 1}`
      }
      onPick={(picked) => {
        if (picked === ALL) onChange(isAll ? [] : options.map((option) => option.value));
        else {
          // What's no longer in the list (someone who left meanwhile) has no row to untick: it goes.
          const listed = value.filter((v) => options.some((option) => option.value === v));
          onChange(
            listed.includes(picked) ? listed.filter((v) => v !== picked) : [...listed, picked]
          );
        }
      }}
    />
  );
}

function PickerField<T extends string>({
  label,
  options,
  placeholder,
  hint,
  isDisabled = false,
  emptyMessage = "Nothing to choose yet.",
  isMulti = false,
  selected,
  words,
  onPick,
}: PickerProps<T> & {
  isMulti?: boolean;
  selected: readonly T[];
  /** What's chosen, as the field shows it. */
  words: string | undefined;
  onPick: (value: T) => void;
}): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const c = usePageColors();
  return (
    <>
      <FieldFrame label={label} hint={hint}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${words ?? placeholder}`}
          accessibilityState={{ disabled: isDisabled }}
          disabled={isDisabled}
          onPress={() => {
            Keyboard.dismiss();
            setIsOpen(true);
          }}
          className="min-h-11 flex-row items-center gap-2 pb-2 pt-1.5 active:opacity-70 disabled:opacity-50"
        >
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontFamily: fonts.medium,
              fontSize: 18,
              color: words !== undefined ? c.text : c.placeholder,
            }}
          >
            {words ?? placeholder}
          </Text>
          <Sym symbol={symbols.down} size={14} color={c.muted} weight="semibold" />
        </Pressable>
      </FieldFrame>
      {isOpen ? (
        <Sheet onClose={() => setIsOpen(false)}>
          {({ close }) => (
            <View style={{ flexShrink: 1, paddingBottom: insets.bottom + 12 }}>
              <SheetHeader title={label} />
              <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20 }}>
                {options.length === 0 ? (
                  <Text
                    style={{
                      paddingVertical: 12,
                      fontFamily: fonts.medium,
                      fontSize: 15,
                      color: c.muted,
                    }}
                  >
                    {emptyMessage}
                  </Text>
                ) : (
                  <SelectList
                    label={label}
                    options={options}
                    selected={selected}
                    isMulti={isMulti}
                    onPick={(value) => {
                      onPick(value);
                      if (!isMulti) close();
                    }}
                  />
                )}
              </SheetScrollView>
              {isMulti ? (
                <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
                  <PillButton label="Done" onPress={close} />
                </View>
              ) : null}
            </View>
          )}
        </Sheet>
      ) : null}
    </>
  );
}
