import type { JSX } from "react";
import { Text, View } from "react-native";

import { fonts, usePageColors } from "@/components/ui/theme";
import { Tick } from "@/components/ui/tick";

/** What has to be true for a task to be done, as a checklist; ticked once it's verified. */
export function CriteriaList({
  criteria,
  verified,
}: {
  criteria: string[];
  verified: boolean;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View>
      {criteria.map((criterion, index) => (
        <View
          key={index}
          accessible
          accessibilityLabel={`${criterion}${verified ? ", met" : ""}`}
          style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
        >
          <Tick isOn={verified} />
          <View
            style={{
              flex: 1,
              minHeight: 52,
              justifyContent: "center",
              paddingVertical: 12,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: c.hairline,
            }}
          >
            <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: c.text }}>
              {criterion}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
