import type { JSX } from "react";
import { Text, View } from "react-native";

import { Sym } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import { taskSymbols } from "./task-symbols";

/** A short notice at the top of a task: waiting for an answer, or (`isDanger`) declined. */
export function TaskBanner({
  title,
  body,
  isDanger = false,
}: {
  title: string;
  body: string;
  isDanger?: boolean;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View
      accessible
      accessibilityRole={isDanger ? "alert" : undefined}
      accessibilityLabel={`${title}. ${body}`}
      style={{
        flexDirection: "row",
        gap: 12,
        borderRadius: 20,
        borderCurve: "continuous",
        backgroundColor: isDanger ? c.dangerSoft : c.panel,
        padding: 16,
      }}
    >
      <Sym
        symbol={isDanger ? taskSymbols.decline : taskSymbols.info}
        size={20}
        color={isDanger ? c.danger : c.text}
      />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: isDanger ? c.danger : c.text }}>
          {title}
        </Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: c.text }}>
          {body}
        </Text>
      </View>
    </View>
  );
}
