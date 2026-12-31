import type { JSX } from "react";
import { View } from "react-native";

import { useChatColors } from "@/components/ui/theme";

import { ChatLine } from "./bubble";
import type { ConnectionState } from "./connection";
import { ChatWall } from "./wall";

const BONES = [190, 240, 150, 210, 120, 230];

/** A chat still being reached: the shape of what's coming, or why it isn't. */
export function RoomLoading({ status }: { status: ConnectionState["status"] }): JSX.Element {
  const { mine, theirs } = useChatColors();
  return (
    <View
      accessible
      accessibilityLabel={status === "off" ? "Chats aren't ready yet" : "Loading messages"}
      style={{ flex: 1, justifyContent: "flex-end", padding: 14, gap: 8 }}
    >
      <ChatWall />
      {status === "off" ? (
        <ChatLine>Chats aren&apos;t ready here yet. Try again later.</ChatLine>
      ) : (
        <>
          {status === "failed" ? (
            <ChatLine>Can&apos;t reach your chats. Trying again…</ChatLine>
          ) : null}
          {BONES.map((width, i) => {
            const isMine = i === 2 || i === 5;
            return (
              <View
                key={i}
                style={{
                  width,
                  height: i % 2 === 0 ? 40 : 58,
                  borderRadius: 16,
                  opacity: 0.6,
                  alignSelf: isMine ? "flex-end" : "flex-start",
                  backgroundColor: isMine ? mine.fill : theirs.fill,
                }}
              />
            );
          })}
        </>
      )}
    </View>
  );
}
