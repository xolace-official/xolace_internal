import type { JSX } from "react";
import { Image } from "react-native";

import { Avatar } from "@/components/people/avatar";
import { TeamLogo } from "@/components/teams/team-logo";
import { symbols } from "@/components/ui/sym";

import type { Chat } from "./chats";

/** A chat's picture, always a circle: the team's logo, a group's own, or two people until it has one. */
export function ChatPicture({
  chat: { name, picture, isTeam },
  size,
}: {
  chat: Pick<Chat, "name" | "picture" | "isTeam">;
  size: number;
}): JSX.Element {
  if (isTeam) return <TeamLogo isRound size={size} name={name} logo={picture} />;
  if (picture === null) return <Avatar size={size} symbol={symbols.people} />;
  return (
    <Image
      accessible={false}
      source={{ uri: picture }}
      resizeMode="cover"
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  );
}
