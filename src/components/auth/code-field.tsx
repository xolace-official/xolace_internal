import { useState, type JSX } from "react";
import { Platform, Text, TextInput, View } from "react-native";

import { normalizeInviteCode } from "@convex/lib/inviteCodes";

import { FieldFrame } from "@/components/planning/field";
import { fonts, usePageColors } from "@/components/ui/theme";

const LENGTH = 8;

/** The code in what was typed or pasted: a whole message works too ("... the code ABCD-EFGH."). */
function codeIn(text: string): string {
  const inMessage = /\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/.exec(text);
  return normalizeInviteCode(inMessage?.[0] ?? text).slice(0, LENGTH);
}

/**
 * A one-time code in eight boxes, four and four, the way it was sent. One invisible input lies over
 * the boxes, so typing, pasting and the phone's own code suggestions all work as usual.
 */
export function CodeField({
  label,
  hint,
  value,
  onChange,
  autoFocus,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (code: string) => void;
  autoFocus?: boolean;
}): JSX.Element {
  const c = usePageColors();
  const [isFocused, setIsFocused] = useState(false);
  const next = Math.min(value.length, LENGTH - 1);
  return (
    <FieldFrame label={label} hint={hint} hasLine={false}>
      <View style={{ height: 54, marginVertical: 4 }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flex: 1, flexDirection: "row", gap: 6 }}
        >
          {Array.from({ length: LENGTH }, (_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                marginLeft: i === LENGTH / 2 ? 10 : 0,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                borderCurve: "continuous",
                borderWidth: 1.5,
                borderColor: isFocused && i === next ? c.text : c.panelHigh,
                backgroundColor: c.panel,
              }}
            >
              <Text
                allowFontScaling={false}
                style={{ fontFamily: fonts.bold, fontSize: 20, color: c.text }}
              >
                {value[i] ?? ""}
              </Text>
            </View>
          ))}
        </View>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={hint}
          value={value}
          onChangeText={(text) => onChange(codeIn(text))}
          autoFocus={autoFocus}
          autoCapitalize="characters"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          autoCorrect={false}
          spellCheck={false}
          // Android's word suggestions would repeat letters in a field that tidies what's typed.
          keyboardType={Platform.OS === "android" ? "visible-password" : "ascii-capable"}
          caretHidden
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            color: "transparent",
            backgroundColor: "transparent",
          }}
        />
      </View>
    </FieldFrame>
  );
}
