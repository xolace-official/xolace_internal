import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { createContext, use, useCallback, useEffect, useSyncExternalStore } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { firstName } from "@/components/board/task-lines";
import { listNames } from "@/components/feedback/someone";
import { uploadFile } from "@/lib/upload-file";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

import type { ChatConnection, ConnectionState } from "./connection";
import { receiptOf, type ChatFeed, type ChatMessage, type ChatView, type Receipt } from "./feed";
import type { PickedPhoto } from "./pick-photo";
import { CADENCE, welcomeMessage } from "./welcome";

/**
 * The chats as the screens use them. Which there are, who is in each and what it's called come from
 * the server (convex/chats.ts); what's written in them comes from Stream (connection.ts, feed.ts).
 */

export type { ChatMessage, ChatView } from "./feed";

/** A chat as the server knows it, without what's written in it. */
export type ChatRow = FunctionReturnType<typeof api.chats.list>[number];
export type Chat = ChatRow & {
  /** False until its messages have been reached: `last` and `unread` aren't known yet. */
  isLoaded: boolean;
  last: ChatMessage | null;
  unread: number;
  typing: readonly Id<"users">[];
  /** How far the last one has got, when it's yours. */
  receipt: Receipt | null;
};

/** The connection chat-provider.tsx holds open. Null for whoever runs Cadence: they're in no chats. */
export const ChatContext = createContext<ChatConnection | null>(null);

const never = () => () => undefined;
const NO_VIEWS: ReadonlyMap<string, ChatView> = new Map();
const noViews = () => NO_VIEWS;

function toChat(row: ChatRow, view: ChatView | undefined): Chat {
  // What was written before you were added isn't yours to see.
  const last = view?.last != null && view.last.at >= row.since ? view.last : null;
  return {
    ...row,
    isLoaded: view !== undefined,
    last,
    unread: view?.unread ?? 0,
    typing: view?.typing ?? [],
    receipt: last === null || view === undefined ? null : receiptOf(last, view.readers),
  };
}
const viewOf = (views: ReadonlyMap<string, ChatView>, { streamId }: ChatRow) =>
  streamId === null ? undefined : views.get(streamId);

/**
 * Your chats: the team's first, then the last one written in; undefined while loading. One between
 * two people shows once something is written in it.
 */
export function useChats(): Chat[] | undefined {
  const rows = useQuery(api.chats.list);
  const connection = use(ChatContext);
  const views = useSyncExternalStore(connection?.subscribe ?? never, connection?.views ?? noViews);
  const me = useSignedInUser();
  const now = useNow();
  return rows
    ?.map((row) => {
      const chat = toChat(row, viewOf(views, row));
      if (row.welcome === null) return chat;
      // Until the chat is opened Cadence's welcome waits there, as if it had just come.
      const { team, at } = row.welcome;
      const last = welcomeMessage(firstName(me.name), team, at ?? now);
      return {
        ...chat,
        unread: chat.unread + Number(at === null),
        last: at === null || last.at >= (chat.last?.at ?? 0) ? last : chat.last,
      };
    })
    .filter((chat) => chat.withId === null || !chat.isLoaded || chat.last !== null)
    .sort((a, b) => Number(b.isTeam) - Number(a.isTeam) || (b.last?.at ?? 0) - (a.last?.at ?? 0));
}

/** One chat, without its messages: undefined while loading, null when you're in none with that id. */
export function useChat(chatId: string): ChatRow | null | undefined {
  const rows = useQuery(api.chats.list);
  return rows === undefined ? undefined : (rows.find((row) => row.id === chatId) ?? null);
}

/** Whether chats can be reached: "failed" keeps trying by itself. */
export function useChatStatus(): ConnectionState["status"] {
  const connection = use(ChatContext);
  return useSyncExternalStore(
    connection?.subscribe ?? never,
    () => connection?.get().status ?? "off"
  );
}

/** What's written in a chat; null until it has been reached. */
export function useFeed(streamId: string | null | undefined): ChatFeed | null {
  const connection = use(ChatContext);
  return useSyncExternalStore(connection?.subscribe ?? never, () =>
    streamId == null ? null : (connection?.get().feeds.get(streamId) ?? null)
  );
}
export function useView(feed: ChatFeed): ChatView {
  return useSyncExternalStore(feed.subscribe, feed.get);
}

/** The same while there may be none yet. */
export function useViewOrNull(feed: ChatFeed | null): ChatView | null {
  return useSyncExternalStore(feed?.subscribe ?? never, () => feed?.get() ?? null);
}

/** Who is writing: "typing…" between two people, "Ama is typing…" in a group. */
export function typingLine(
  typing: readonly Id<"users">[],
  nameOf: (id: Id<"users">) => string,
  isGroup: boolean
): string {
  if (!isGroup) return "typing…";
  if (typing.length > 2) return `${typing.length} people are typing…`;
  const who = listNames(typing.map((id) => firstName(nameOf(id))));
  return `${who} ${typing.length === 1 ? "is" : "are"} typing…`;
}

/** How many chats have something new, the ones you muted left out (the Talks tab's dot). */
export function useUnreadChats(): number {
  const rows = useQuery(api.chats.list);
  const connection = use(ChatContext);
  return useSyncExternalStore(connection?.subscribe ?? never, () => {
    const views = connection?.views() ?? NO_VIEWS;
    return (rows ?? []).filter(
      (row) => !row.isMuted && (row.welcome?.at === null || (viewOf(views, row)?.unread ?? 0) > 0)
    ).length;
  });
}

/** Messages with these words in your chats, the newest first. */
export function useSearchMessages() {
  const connection = use(ChatContext);
  // The same one each time: a search starts again when this changes.
  return useCallback(
    async (words: string) => (await connection?.search(words)) ?? [],
    [connection]
  );
}

/**
 * Cadence's welcome in the team's chat, null elsewhere. The first time you're there it comes a moment
 * after the chat opens, as if just sent.
 */
export function useWelcome(chat: ChatRow | null | undefined): ChatMessage | null {
  const me = useSignedInUser();
  const come = useMutation(api.chats.welcome);
  const welcome = chat?.welcome ?? null;
  const isDue = welcome !== null && welcome.at === null;
  useEffect(() => {
    if (!isDue) return;
    const timer = setTimeout(() => void come({}).catch(() => undefined), 900);
    return () => clearTimeout(timer);
  }, [isDue, come]);
  return welcome?.at == null ? null : welcomeMessage(firstName(me.name), welcome.team, welcome.at);
}

/** Who is in it, you first; undefined until the team has loaded. */
export function useChatPeople(chat: ChatRow | null | undefined) {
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
    id === me._id
      ? "You"
      : id === CADENCE
        ? "Cadence"
        : (users?.find((user) => user._id === id)?.name ?? "Someone");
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

/** What you can do with a chat itself. Each throws what the server says when it can't. */
export function useChatActions() {
  const uploadUrl = useMutation(api.chats.uploadUrl);
  const setPicture = useMutation(api.chats.setPicture);
  const upload = async ({ uri, type }: PickedPhoto): Promise<Id<"_storage">> => {
    const answer = await uploadFile(await uploadUrl(), uri, type);
    return (JSON.parse(answer) as { storageId: Id<"_storage"> }).storageId;
  };
  return {
    /** Null takes it away. */
    setPicture: async (chatId: string, photo: PickedPhoto | null) => {
      await setPicture({ chatId, storageId: photo === null ? null : await upload(photo) });
    },
    setMuted: useMutation(api.chats.setMuted),
    rename: useMutation(api.chats.rename),
    /** Your chat with someone, made the first time. */
    make: useMutation(api.chats.make),
    addPeople: useMutation(api.chats.addPeople),
    removePerson: useMutation(api.chats.removePerson),
    leave: useMutation(api.chats.leave),
  };
}
