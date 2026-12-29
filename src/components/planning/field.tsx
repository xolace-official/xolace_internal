import { useState, type JSX, type ReactNode } from "react";
import { Text, TextInput, View, type TextInputProps } from "react-native";

import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

/** A form's question and the line under its answer. Every kind of field sits in one. */
export function FieldFrame({
  label,
  hint,
  isFocused = false,
  hasLine = true,
  children,
}: {
  label: string;
  hint?: string;
  isFocused?: boolean;
  hasLine?: boolean;
  children: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.muted }}>{label}</Text>
      {hasLine ? (
        <View
          style={{ borderBottomWidth: 1.5, borderBottomColor: isFocused ? c.text : c.hairline }}
        >
          {children}
        </View>
      ) : (
        children
      )}
      {hint !== undefined ? (
        <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: c.muted }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** The words typed into a field, on the page itself: no box. */
export function FieldInput({ style, ...props }: TextInputProps): JSX.Element {
  const c = usePageColors();
  return (
    <TextInput
      placeholderTextColor={c.placeholder}
      selectionColor={c.text}
      cursorColor={c.text}
      textAlignVertical={props.multiline === true ? "top" : "center"}
      {...props}
      style={[
        {
          minHeight: 44,
          paddingTop: 8,
          paddingBottom: 10,
          paddingHorizontal: 0,
          fontFamily: fonts.medium,
          fontSize: 18,
          color: c.text,
        },
        style,
      ]}
    />
  );
}

/** A text field: the question, the answer, a line. It grows as more is typed (`multiline`). */
export function Field({
  label,
  hint,
  ...input
}: { label: string; hint?: string } & TextInputProps): JSX.Element {
  const [isFocused, setIsFocused] = useState(false);
  return (
    <FieldFrame label={label} hint={hint} isFocused={isFocused}>
      <FieldInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        {...input}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
      />
    </FieldFrame>
  );
}

/** An answer that's settled: shown like the others, with a small lock. */
export function LockedField({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View accessible accessibilityLabel={[label, value, hint].filter(Boolean).join(". ")}>
      <FieldFrame label={label} hint={hint}>
        <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: fonts.medium,
              fontSize: 18,
              color: c.muted,
            }}
          >
            {value}
          </Text>
          <Sym symbol={symbols.password} size={18} color={c.muted} weight="semibold" />
        </View>
      </FieldFrame>
    </View>
  );
}
