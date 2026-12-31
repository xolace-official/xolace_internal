import type { JSX } from "react";
import { Platform, Pressable, Switch, Text, View } from "react-native";

import { ListRow, RowIcon } from "@/components/ui/list-row";
import { Sym, symbols, type SymbolSpec } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

/** A row's words: what it is, and a quiet line under it. */
function Words({
  title,
  detail,
  isDanger = false,
}: {
  title: string;
  detail?: string;
  isDanger?: boolean;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text
        style={{
          fontFamily: fonts.medium,
          fontSize: 17,
          lineHeight: 22,
          color: isDanger ? c.danger : c.text,
        }}
      >
        {title}
      </Text>
      {detail !== undefined ? (
        <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 19, color: c.muted }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}

/** A setting that opens something: its icon, what it is, what's in it, an arrow. */
export function SettingRow({
  symbol,
  title,
  detail,
  isFirst = false,
  isDanger = false,
  onPress,
}: {
  symbol: SymbolSpec;
  title: string;
  detail?: string;
  isFirst?: boolean;
  /** It takes something away for good: red. */
  isDanger?: boolean;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  return (
    <ListRow
      leading={<RowIcon symbol={symbol} isDanger={isDanger} />}
      leadingWidth={28}
      accessibilityLabel={[title, detail].filter(Boolean).join(", ")}
      isFirst={isFirst}
      minHeight={66}
      onPress={onPress}
    >
      <Words title={title} detail={detail} isDanger={isDanger} />
      <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />
    </ListRow>
  );
}

/** The browser preview ignores `thumbColor` when it's on. */
const PREVIEW_THUMB = (color: string): object =>
  Platform.OS === "web" ? { activeThumbColor: color } : {};

/** A setting that is on or off. The whole row switches it. */
export function SwitchRow({
  symbol,
  title,
  detail,
  isOn,
  isFirst = false,
  onChange,
}: {
  symbol: SymbolSpec;
  title: string;
  detail: string;
  isOn: boolean;
  isFirst?: boolean;
  onChange: (isOn: boolean) => void;
}): JSX.Element {
  const c = usePageColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      aria-checked={isOn}
      accessibilityLabel={`${title}, ${detail}`}
      onPress={() => onChange(!isOn)}
      style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
    >
      <View style={{ width: 28, alignItems: "center" }}>
        <RowIcon symbol={symbol} />
      </View>
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          minHeight: 66,
          paddingVertical: 12,
          borderTopWidth: isFirst ? 0 : 1,
          borderTopColor: c.hairline,
        }}
      >
        <Words title={title} detail={detail} />
        {/* The picture of the switch: the row is the control. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch
            value={isOn}
            trackColor={{ false: c.panelHigh, true: c.text }}
            thumbColor={c.page}
            {...PREVIEW_THUMB(c.page)}
            ios_backgroundColor={c.panelHigh}
          />
        </View>
      </View>
    </Pressable>
  );
}

/** A quiet paragraph under some rows. */
export function SettingNote({ children }: { children: string }): JSX.Element {
  const c = usePageColors();
  return (
    <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 21, color: c.muted }}>
      {children}
    </Text>
  );
}
