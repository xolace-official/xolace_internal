import type { JSX } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListRow } from "@/components/ui/list-row";
import { Sheet, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import type { PhotoChoice } from "./use-change-photo";

/** Where a new picture or logo comes from, or back to initials. */
export function PictureSheet({
  title,
  hasPicture,
  onChoose,
  onClose,
}: {
  title: string;
  hasPicture: boolean;
  /** Called as the card starts to close: open the camera or photos from `onClose`. */
  onChoose: (choice: PhotoChoice) => void;
  onClose: () => void;
}): JSX.Element {
  return (
    <Sheet onClose={onClose}>
      <Body title={title} hasPicture={hasPicture} onChoose={onChoose} />
    </Sheet>
  );
}

function Body({
  title,
  hasPicture,
  onChoose,
}: {
  title: string;
  hasPicture: boolean;
  onChoose: (choice: PhotoChoice) => void;
}): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const { close } = useSheet();
  const rows = [
    { key: "camera", symbol: symbols.camera, label: "Take a photo", color: c.text },
    { key: "library", symbol: symbols.photo, label: "Choose from your phone", color: c.text },
    ...(hasPicture
      ? [{ key: "remove", symbol: symbols.trash, label: "Remove it", color: c.danger } as const]
      : []),
  ] as const;
  return (
    <View style={{ paddingBottom: insets.bottom + 12 }}>
      <SheetHeader title={title} />
      <View style={{ paddingHorizontal: 20 }}>
        {rows.map(({ key, symbol, label, color }, i) => (
          <ListRow
            key={key}
            leading={<Sym symbol={symbol} size={24} color={color} />}
            leadingWidth={28}
            accessibilityLabel={label}
            isFirst={i === 0}
            minHeight={58}
            onPress={() => {
              onChoose(key);
              close();
            }}
          >
            <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, color }}>{label}</Text>
          </ListRow>
        ))}
      </View>
    </View>
  );
}
