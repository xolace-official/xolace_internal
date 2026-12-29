import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "heroui-native";
import type { JSX } from "react";
import { Pressable, View } from "react-native";

import { LinkButton } from "@/components/ui/pill-button";

import { FieldFrame, FieldInput } from "./field";

/**
 * Editable list of acceptance criteria — the checklist the verifier ticks off later.
 * Blank rows are ignored on save.
 */
export function CriteriaEditor({
  value,
  onChange,
  label = "Done when",
  hint,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  label?: string;
  hint?: string;
}): JSX.Element {
  const muted = useThemeColor("muted");
  const rows = value.length === 0 ? [""] : value;

  function update(index: number, text: string) {
    onChange(rows.map((row, i) => (i === index ? text : row)));
  }
  function remove(index: number) {
    onChange(rows.filter((_, i) => i !== index));
  }

  return (
    <FieldFrame label={label} hint={hint} hasLine={false}>
      {rows.map((row, index) => (
        <View key={index} className="flex-row items-center gap-2 border-b border-border">
          <FieldInput
            style={{ flex: 1 }}
            value={row}
            onChangeText={(text) => update(index, text)}
            placeholder="e.g. Works on a small iPhone"
            accessibilityLabel={`Check ${index + 1}`}
          />
          {rows.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove check ${index + 1}`}
              hitSlop={8}
              onPress={() => remove(index)}
              className="active:opacity-60"
            >
              <Ionicons name="close-circle" size={22} color={muted} />
            </Pressable>
          ) : null}
        </View>
      ))}
      <View className="self-start">
        <LinkButton label="+ Add another" onPress={() => onChange([...rows, ""])} />
      </View>
    </FieldFrame>
  );
}
