import type { JSX } from "react";
import { TextInput, View } from "react-native";

import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

/** The search over a list of chats or people. */
export function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View
      style={{
        height: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderRadius: 22,
        paddingHorizontal: 16,
        backgroundColor: c.panel,
      }}
    >
      <Sym symbol={symbols.search} size={18} color={c.muted} />
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder="Search"
        placeholderTextColor={c.muted}
        selectionColor={c.text}
        cursorColor={c.text}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={{
          flex: 1,
          height: 44,
          paddingVertical: 0,
          fontFamily: fonts.medium,
          fontSize: 16,
          color: c.text,
        }}
      />
    </View>
  );
}
