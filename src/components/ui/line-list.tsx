import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { Avatar } from "@/components/people/avatar";

import { ListRow } from "./list-row";
import { ProgressRing } from "./progress-ring";
import { SeeAll } from "./see-all";
import type { SymbolSpec } from "./sym";
import { fonts, usePageColors } from "./theme";

export type Line = {
  key: string;
  /** Whose it is: their initials lead the row. */
  name: string;
  /** A task of your own: how far along it is leads the row instead. */
  percent?: number;
  /** An icon instead of initials, e.g. for everyone, or a tick once it's done. */
  symbol?: SymbolSpec;
  title: string;
  detail: string;
  /** On the right, like a chat's time. */
  aside?: string;
  isLate?: boolean;
  /** Without it the row is greyed out: there's nothing to open. */
  onPress?: () => void;
  /** Held down: more to do with it. */
  onLongPress?: () => void;
};

/** A plain list, like a list of chats: who, what, and when on the right. A few, then "See all". */
export function LineList({
  lines,
  shown = 5,
  empty,
}: {
  lines: readonly Line[];
  shown?: number;
  empty: string;
}): JSX.Element {
  const c = usePageColors();
  const [showAll, setShowAll] = useState(false);
  if (lines.length === 0) {
    return <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>{empty}</Text>;
  }
  return (
    <View>
      {(showAll ? lines : lines.slice(0, shown)).map((line, i) => (
        <ListRow
          key={line.key}
          leading={
            line.percent === undefined ? (
              <Avatar
                size={46}
                name={line.name}
                symbol={line.symbol}
                dim={line.onPress === undefined}
              />
            ) : (
              <ProgressRing percent={line.percent} color={c.text} />
            )
          }
          leadingWidth={46}
          accessibilityLabel={[
            line.title,
            line.detail,
            line.aside,
            line.percent === undefined ? undefined : `${line.percent} percent done`,
          ]
            .filter(Boolean)
            .join(", ")}
          isFirst={i === 0}
          onPress={line.onPress}
          onLongPress={line.onLongPress}
          accessibilityHint={line.onLongPress === undefined ? undefined : "Hold for more"}
        >
          <View style={{ flex: 1, gap: 2, opacity: line.onPress === undefined ? 0.5 : 1 }}>
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: c.text }}
            >
              {line.title}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}
            >
              {line.detail}
            </Text>
          </View>
          {line.aside !== undefined ? (
            <Text
              style={{
                fontFamily: fonts.medium,
                fontSize: 14,
                color: line.isLate === true ? c.danger : c.muted,
              }}
            >
              {line.aside}
            </Text>
          ) : null}
        </ListRow>
      ))}
      {lines.length > shown ? (
        <SeeAll count={lines.length} isOpen={showAll} onPress={() => setShowAll((all) => !all)} />
      ) : null}
    </View>
  );
}
