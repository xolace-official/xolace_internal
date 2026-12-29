import type { JSX } from "react";
import { View } from "react-native";

import { PillButton } from "./pill-button";

/** Under a list cut short: opens the rest, or puts it away again. */
export function SeeAll({
  count,
  isOpen,
  onPress,
}: {
  count: number;
  isOpen: boolean;
  onPress: () => void;
}): JSX.Element {
  return (
    <View style={{ marginTop: 8 }}>
      <PillButton
        label={isOpen ? "Show fewer" : `See all ${count}`}
        variant="secondary"
        onPress={onPress}
      />
    </View>
  );
}
