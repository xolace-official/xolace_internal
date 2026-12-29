import type { JSX } from "react";
import { Text, View } from "react-native";

import { fonts, usePageColors } from "@/components/ui/theme";
import { useAnnounce } from "@/lib/use-announce";

/** Why it didn't work, just above the button that was pressed. Read out by screen readers. */
export function FormError({ message }: { message: string | null }): JSX.Element | null {
  useAnnounce(message);
  const c = usePageColors();
  if (message === null) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{
        borderRadius: 14,
        borderCurve: "continuous",
        backgroundColor: c.dangerSoft,
        paddingHorizontal: 14,
        paddingVertical: 12,
      }}
    >
      <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: c.danger }}>
        {message}
      </Text>
    </View>
  );
}
