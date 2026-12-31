import { useLocalSearchParams } from "expo-router";
import type { JSX } from "react";
import { View } from "react-native";

import { firstName } from "@/components/board/task-lines";
import { ChatBar } from "@/components/chat/chat-bar";
import {
  typingLine,
  useChat,
  useChatStatus,
  useFeed,
  useNames,
  useViewOrNull,
} from "@/components/chat/chats";
import { ChatRoom } from "@/components/chat/room";
import { RoomLoading } from "@/components/chat/room-loading";
import { DetailPage, PageNotFound } from "@/components/ui/detail-page";
import { usePageColors } from "@/components/ui/theme";

/** The replies to one message, kept apart from the chat it's in. */
export default function ThreadScreen(): JSX.Element {
  const { chatId, messageId } = useLocalSearchParams<{ chatId: string; messageId: string }>();
  const chat = useChat(chatId);
  const main = useFeed(chat?.streamId);
  const thread = main?.threadOf(messageId) ?? null;
  const view = useViewOrNull(thread);
  const status = useChatStatus();
  const nameOf = useNames();
  const c = usePageColors();

  if (chat === null || (chat !== undefined && main !== null && thread === null)) {
    return (
      <DetailPage title="">
        <PageNotFound message="These replies aren't there any more." />
      </DetailPage>
    );
  }
  const typing = view?.typing ?? [];
  const from = view?.parent?.from;
  const line =
    typing.length > 0
      ? typingLine(typing, nameOf, true)
      : from === undefined
        ? (chat?.name ?? " ")
        : nameOf(from) === "You"
          ? `To your message in ${chat?.name ?? "the chat"}`
          : `To ${firstName(nameOf(from))} in ${chat?.name ?? "the chat"}`;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <ChatBar title="Thread" line={line} />
      {thread === null || chat === undefined ? (
        <RoomLoading status={status} />
      ) : (
        <ChatRoom
          key={messageId}
          feed={thread}
          chatId={chat.id}
          chatName={chat.name}
          since={chat.since}
          isGroup
          isThread
          closed={null}
        />
      )}
    </View>
  );
}
