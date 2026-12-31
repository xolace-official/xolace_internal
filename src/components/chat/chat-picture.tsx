import type { JSX } from "react";
import { Image, View } from "react-native";

import { Avatar } from "@/components/people/avatar";
import { TeamLogo } from "@/components/teams/team-logo";
import { symbols } from "@/components/ui/sym";

import type { Chat } from "./chats";

const EDGE = 2;

/** A chat's picture, always a circle: the team's logo, the other person's, or a group's
 * own (two people until it has one). */
export function ChatPicture({
  chat: { name, picture, isTeam, withId },
  size,
}: {
  chat: Pick<Chat, "name" | "picture" | "isTeam" | "withId">;
  size: number;
}): JSX.Element {
  // An Avatar has a thin edge the colour of the page: the others leave the same room.
  if (isTeam) {
    return (
      <View style={{ padding: EDGE }}>
        <TeamLogo isRound size={size - 2 * EDGE} name={name} logo={picture} />
      </View>
    );
  }
  if (withId !== null) return <Avatar size={size} name={name} />;
  if (picture === null) return <Avatar size={size} symbol={symbols.people} />;
  return (
    <Image
      accessible={false}
      source={{ uri: picture }}
      resizeMode="cover"
      style={{
        width: size - 2 * EDGE,
        height: size - 2 * EDGE,
        margin: EDGE,
        borderRadius: size / 2,
      }}
    />
  );
}
