import type { JSX } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SelectList } from "@/components/ui/select-list";
import { Sheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { chooseTheme, useThemeChoice } from "@/lib/theme-preference";

export const THEME_LABELS = {
  system: "Same as your phone",
  light: "Light",
  dark: "Dark",
} as const;

/** System, Light or Dark. It changes as you tap, so you can see it before you close the card. */
export function ThemeSheet({ onClose }: { onClose: () => void }): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const icon = (symbol: (typeof symbols)[keyof typeof symbols]) => (
    <Sym symbol={symbol} size={24} color={c.text} />
  );
  const choice = useThemeChoice();
  return (
    <Sheet onClose={onClose}>
      <SheetHeader title="Theme" note="How Cadence looks on this phone." />
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 12 }}>
        <SelectList
          label="Theme"
          options={[
            {
              value: "system",
              label: "System",
              description: THEME_LABELS.system,
              leading: icon(symbols.phone),
            },
            { value: "light", label: "Light", leading: icon(symbols.sun) },
            { value: "dark", label: "Dark", leading: icon(symbols.moon) },
          ]}
          selected={[choice]}
          onPick={chooseTheme}
        />
      </View>
    </Sheet>
  );
}
