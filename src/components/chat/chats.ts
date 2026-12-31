import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { Reaction } from "@convex/lib/validators";

import { firstName } from "@/components/board/task-lines";
import { listNames } from "@/components/feedback/someone";
import { uploadFile } from "@/lib/upload-file";
import { useSignedInUser } from "@/lib/use-current-user";

import type { PickedPhoto } from "./pick-photo";

/** The team's chats, as the screens use them (the server's side: convex/chats.ts). */

export type Chat = FunctionReturnType<typeof api.chats.list>[number];
export type ChatMessage = FunctionReturnType<typeof api.chats.messages>["page"][number];

/** Messages loaded at once, and each time you scroll back to the end of them. */
const PAGE = 40;

/** Your chats: the team's first, then the last one written in; undefined while loading. */
export function useChats(): Chat[] | undefined {
  return useQuery(api.chats.list);
}

/** One chat: undefined while loading, null when you're in none with that id. */
export function useChat(chatId: string): Chat | null | undefined {
  const chats = useChats();
  return chats === undefined ? undefined : (chats.find((chat) => chat.id === chatId) ?? null);
}

/** What's written in it, the newest first. */
export function useMessages(chatId: string) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.chats.messages,
    { chatId },
    { initialNumItems: PAGE }
  );
  return {
    messages: results,
    isAll: status === "Exhausted",
    loadOlder: () => {
      if (status === "CanLoadMore") loadMore(PAGE);
    },
  };
}

/** How many chats have something new, the ones you muted left out (the Talks tab's dot). */
export function useUnreadChats(): number {
  return (useChats() ?? []).filter((chat) => chat.unread > 0 && !chat.isMuted).length;
}

/** Who is in it, you first; undefined until the team has loaded. */
export function useChatPeople(chat: Chat | null | undefined) {
  const me = useSignedInUser();
  const users = useQuery(api.users.list);
  return users
    ?.filter((user) => user.isActive && (chat?.people?.includes(user._id) ?? true))
    .sort((a, b) => Number(b._id === me._id) - Number(a._id === me._id));
}

/** Everyone's name by id, people who have left included: "You" for you. */
export function useNames(): (id: Id<"users">) => string {
  const me = useSignedInUser();
  const users = useQuery(api.users.list);
  return (id) =>
    id === me._id ? "You" : (users?.find((user) => user._id === id)?.name ?? "Someone");
}

/** A line in the middle for something done rather than written: "Ama added you and Kofi". */
export function eventLine(
  { from, event }: ChatMessage,
  nameOf: (id: Id<"users">) => string
): string {
  const short = (id: Id<"users">) => (nameOf(id) === "You" ? "You" : firstName(nameOf(id)));
  if (event === null) return "";
  if (event.did === "made") return `${short(from)} made this group`;
  if (event.did === "left") return `${short(from)} left`;
  const who = listNames(event.people.map(short).map((name) => (name === "You" ? "you" : name)));
  return event.did === "added" ? `${short(from)} added ${who}` : `${short(from)} took ${who} out`;
}

/** What you can do in your chats. Each throws what the server says when it can't. */
export function useChatActions() {
  const uploadUrl = useMutation(api.chats.uploadUrl);
  const send = useMutation(api.chats.send);
  const react = useMutation(api.chats.react);
  const setPicture = useMutation(api.chats.setPicture);
  const upload = async ({ uri, type }: PickedPhoto): Promise<Id<"_storage">> => {
    const answer = await uploadFile(await uploadUrl(), uri, type);
    return (JSON.parse(answer) as { storageId: Id<"_storage"> }).storageId;
  };
  return {
    send: async (
      chatId: string,
      message: {
        text: string;
        photo?: PickedPhoto;
        taskId?: Id<"tasks">;
        replyTo?: Id<"chatMessages">;
      }
    ) => {
      const { text, photo, taskId, replyTo } = message;
      const photoId = photo === undefined ? undefined : await upload(photo);
      await send({ chatId, text, photoId, taskId, replyTo });
    },
    /** The same reaction again takes it back. */
    react: async (message: ChatMessage, as: Reaction, mine: Reaction | undefined) => {
      await react({ messageId: message.id, as: as === mine ? null : as });
    },
    /** Null takes it away. */
    setPicture: async (chatId: string, photo: PickedPhoto | null) => {
      await setPicture({ chatId, storageId: photo === null ? null : await upload(photo) });
    },
    markSeen: useMutation(api.chats.markSeen),
    setMuted: useMutation(api.chats.setMuted),
    rename: useMutation(api.chats.rename),
    make: useMutation(api.chats.make),
    addPeople: useMutation(api.chats.addPeople),
    removePerson: useMutation(api.chats.removePerson),
    leave: useMutation(api.chats.leave),
    /** Takes back a message of yours, for everyone. */
    remove: useMutation(api.chats.remove),
  };
}
