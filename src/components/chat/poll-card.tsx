import type { JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { plural } from "@/components/board/board-stats";
import { Avatar } from "@/components/people/avatar";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts } from "@/components/ui/theme";
import type { Id } from "@convex/_generated/dataModel";

import type { Poll } from "./feed";

/** A question with answers to tap, how many chose each, and the last few who did. */
export function PollCard({
  poll,
  ink,
  muted,
  nameOf,
  onVote,
  onHold,
}: {
  poll: Poll;
  ink: string;
  muted: string;
  nameOf: (id: Id<"users">) => string;
  onVote: (optionId: string) => void;
  onHold: () => void;
}): JSX.Element {
  const most = Math.max(1, ...poll.options.map(({ votes }) => votes));
  const all = poll.options.reduce((sum, { votes }) => sum + votes, 0);
  return (
    <View style={{ width: 250, gap: 4, paddingVertical: 2 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: ink }}>
        {poll.question}
      </Text>
      <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: muted }}>
        {[
          poll.isClosed ? "Ended" : poll.isMany ? "Choose one or more" : "Choose one",
          all === 0 ? null : plural(all, "vote"),
        ]
          .filter(Boolean)
          .join(", ")}
      </Text>
      {poll.options.map(({ id, text, votes, isMine, voters }) => (
        <Pressable
          key={id}
          accessibilityRole={poll.isMany ? "checkbox" : "radio"}
          accessibilityLabel={`${text}, ${plural(votes, "vote")}`}
          accessibilityState={{ checked: isMine, disabled: poll.isClosed }}
          disabled={poll.isClosed}
          onPress={() => onVote(id)}
          onLongPress={onHold}
          style={({ pressed }) => ({
            minHeight: 48,
            justifyContent: "center",
            gap: 6,
            paddingVertical: 6,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: poll.isMany ? 7 : 11,
                borderWidth: isMine ? 0 : 1.5,
                borderColor: muted,
                backgroundColor: isMine ? ink : "transparent",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {isMine ? <Tick ink={ink} /> : null}
            </View>
            <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: ink }}>
              {text}
            </Text>
            <View style={{ flexDirection: "row" }}>
              {voters.slice(0, 2).map((voter, i) => (
                <View key={voter} style={{ marginLeft: i === 0 ? 0 : -8 }}>
                  <Avatar size={22} name={nameOf(voter)} />
                </View>
              ))}
            </View>
            <Text
              style={{
                minWidth: 14,
                textAlign: "right",
                fontFamily: fonts.bold,
                fontSize: 14,
                color: ink,
              }}
            >
              {votes}
            </Text>
          </View>
          <View style={{ height: 6, marginLeft: 32, borderRadius: 3, overflow: "hidden" }}>
            <View
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                backgroundColor: muted,
                opacity: 0.25,
              }}
            />
            <View
              style={{
                width: `${(votes / most) * 100}%`,
                height: 6,
                borderRadius: 3,
                backgroundColor: ink,
              }}
            />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** The tick on a chosen answer, in the colour the bubble isn't. */
function Tick({ ink }: { ink: string }): JSX.Element {
  // Light ink sits on a dark bubble, and the other way round.
  const isLightInk = Number.parseInt(ink.slice(1, 3), 16) > 127;
  return (
    <Sym symbol={symbols.check} size={13} weight="bold" color={isLightInk ? "black" : "white"} />
  );
}
