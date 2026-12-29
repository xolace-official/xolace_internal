import type { JSX } from "react";
import { Text, View } from "react-native";

import { Avatar } from "@/components/people/avatar";

import { fonts, usePageColors } from "./theme";

/** The most circles in a row of people; with more people the last one is a count. */
const CIRCLES = 3;

/** People as overlapping circles: up to three, or two and "+2". */
export function PeopleStack({
  people,
  size,
}: {
  people: readonly { id: string; name: string }[];
  size: number;
}): JSX.Element | null {
  const c = usePageColors();
  if (people.length === 0) return null;
  const shown = people.slice(0, people.length > CIRCLES ? CIRCLES - 1 : CIRCLES);
  const more = people.length - shown.length;
  const overlap = -size * 0.2;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      {shown.map(({ id, name }, i) => (
        <View key={id} style={{ marginLeft: i === 0 ? 0 : overlap }}>
          <Avatar size={size} name={name} />
        </View>
      ))}
      {more > 0 ? (
        <View
          style={{
            width: size,
            height: size,
            marginLeft: overlap,
            borderRadius: size / 2,
            borderWidth: 2,
            borderColor: c.page,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.text,
          }}
        >
          <Text
            allowFontScaling={false}
            style={{ fontFamily: fonts.bold, fontSize: size * 0.34, color: c.page }}
          >
            +{more}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
