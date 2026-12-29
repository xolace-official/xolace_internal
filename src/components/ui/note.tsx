import type { JSX, ReactNode } from "react";
import { Text } from "react-native";

import { fonts, usePageColors } from "./theme";

/** A quiet explanation between a form's fields. */
export function Note({ children }: { children: ReactNode }): JSX.Element {
  const c = usePageColors();
  return (
    <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted }}>
      {children}
    </Text>
  );
}
