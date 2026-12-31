import type { JSX } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import type { Id } from "@convex/_generated/dataModel";

import { firstName } from "@/components/board/task-lines";
import { Avatar } from "@/components/people/avatar";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { tick } from "@/lib/haptics";

type Face = { _id: Id<"users">; name: string; title: string };

const FACE = 68;
/** Wide enough for a face; on a phone the last one is cut off, which says the row moves. */
const CELL = 88;

/**
 * The team as faces (their pictures, or initials) in a row you swipe sideways: tap to choose, tap
 * again to take off. The head comes first. `inset` is the space beside it, which the row slides
 * under to the edge of the card.
 */
export function FacePicker({
  people,
  headId,
  selected,
  onToggle,
  inset,
}: {
  people: readonly Face[];
  headId?: string;
  selected: readonly Id<"users">[];
  onToggle: (id: Id<"users">) => void;
  inset: number;
}): JSX.Element {
  const c = usePageColors();
  const sorted = [...people].sort((a, b) => Number(b._id === headId) - Number(a._id === headId));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -inset }}
      // The first face lines up with the words above it, not its cell.
      contentContainerStyle={{ paddingHorizontal: inset - (CELL - FACE) / 2 + 4 }}
    >
      {sorted.map((person) => {
        const isOn = selected.includes(person._id);
        const about = person._id === headId ? "Head" : person.title;
        return (
          <Pressable
            key={person._id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isOn }}
            aria-checked={isOn}
            accessibilityLabel={[person.name, about].filter(Boolean).join(", ")}
            onPress={() => {
              tick();
              onToggle(person._id);
            }}
            style={({ pressed }) => ({
              width: CELL,
              alignItems: "center",
              paddingHorizontal: 4,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View
              style={{
                padding: 2,
                borderWidth: 2,
                borderRadius: 999,
                borderColor: isOn ? c.text : "transparent",
              }}
            >
              <Avatar size={FACE} name={person.name} />
              {isOn ? (
                <View
                  style={{
                    position: "absolute",
                    right: -2,
                    bottom: -2,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    borderWidth: 2,
                    borderColor: c.page,
                    backgroundColor: c.text,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Sym symbol={symbols.check} size={11} color={c.page} weight="bold" />
                </View>
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{
                marginTop: 6,
                fontFamily: isOn ? fonts.bold : fonts.semibold,
                fontSize: 14,
                color: c.text,
              }}
            >
              {firstName(person.name)}
            </Text>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}
            >
              {about}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
