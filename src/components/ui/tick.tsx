import type { JSX } from "react";
import { View } from "react-native";

import { Sym, symbols } from "./sym";
import { usePageColors } from "./theme";

/** The round tick beside anything that is chosen, checked or done. */
export function Tick({ isOn }: { isOn: boolean }): JSX.Element {
  const c = usePageColors();
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: isOn ? 0 : 1.5,
        borderColor: c.muted,
        backgroundColor: isOn ? c.text : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {isOn ? <Sym symbol={symbols.check} size={13} color={c.page} weight="bold" /> : null}
    </View>
  );
}
