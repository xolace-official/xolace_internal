import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { logActivity } from "./activity";
import { can, loadTeamOf } from "./auth";
import { DELETED_NAME } from "./accountDelete";
import { CHAT_LIMITS, TEAM_CHAT } from "./constants";
import { appError } from "./errors";
import { clip, queuePush } from "./push";
import { streamIsOn } from "./stream";
import { inTeam, loadActivePeople } from "./teams";
import type { ChatEvent } from "./validators";

/**
 * The rules of chats (convex/chats.ts). A team's own chat is everyone's on it, and is only a row once
 * someone opens or changes it: until then, and in the app always, it goes by `TEAM_CHAT`. A group is
 * read only by whoever is in it (`chatPeople`), admins included, from when they were added. A
 * one-to-one chat is for its two people, and nobody else is ever in it. The messages are on Stream,
 * which is told who is in each chat by `queueSync`: call it whenever that changes.
 */

/** Has Stream follow a change to who is in a chat, and write its line in it if there is one. */
export async function queueSync(
  ctx: MutationCtx,
  chatId: Id<"chats">,
  done?: { by: Id<"users">; event: ChatEvent }
): Promise<void> {
  if (!streamIsOn()) return;
  await ctx.scheduler.runAfter(0, internal.stream.sync, {
    chatId,
    event: done === undefined ? undefined : { id: crypto.randomUUID(), ...done },
  });
}

/** The same for every chat someone is in: they were deactivated or deleted their account, or came back. */
export async function syncChatsOf(ctx: MutationCtx, user: Doc<"users">): Promise<void> {
  const { chat } = await teamChatOf(ctx, user);
  if (chat !== null) await queueSync(ctx, chat._id);
  const rows = await ctx.db
    .query("chatPeople")
    .withIndex("by_userId", (q) => q.eq("userId", user._id))
    .take(CHAT_LIMITS.groups + 1);
  for (const { chatId } of rows) if (chatId !== chat?._id) await queueSync(ctx, chatId);
}

/** What a chat between two people goes by here, whichever of them asks. */
export const directKey = (a: Id<"users">, b: Id<"users">): string => [a, b].sort().join("_");

/** The other person in a one-to-one chat; undefined in any other. */
export function otherIn(chat: Doc<"chats">, userId: Id<"users">): Id<"users"> | undefined {
  return chat.direct?.split("_").find((id) => id !== userId) as Id<"users"> | undefined;
}

/** A chat you're in. `chat` is null for a team's chat nobody has used yet. */
export type OpenChat = {
  chat: Doc<"chats"> | null;
  isTeam: boolean;
  /** Your row in it. In a team's chat, unset until you mute it. */
  mine: Doc<"chatPeople"> | null;
  /** You see messages from here on: when you were added to the group. */
  since: number;
};

export async function teamChatOf(ctx: QueryCtx, user: Doc<"users">): Promise<OpenChat> {
  const chat = await ctx.db
    .query("chats")
    .withIndex("by_teamId_and_isTeam", (q) => q.eq("teamId", user.teamId).eq("isTeam", true))
    .first();
  const mine = chat === null ? null : await myRow(ctx, chat._id, user._id);
  return { chat, isTeam: true, mine, since: 0 };
}

async function myRow(ctx: QueryCtx, chatId: Id<"chats">, userId: Id<"users">) {
  return await ctx.db
    .query("chatPeople")
    .withIndex("by_chatId_and_userId", (q) => q.eq("chatId", chatId).eq("userId", userId))
    .unique();
}

/** The chat with this id, if you're in it; null otherwise, as if it weren't there. */
export async function openChat(
  ctx: QueryCtx,
  user: Doc<"users">,
  chatId: string
): Promise<OpenChat | null> {
  if (chatId === TEAM_CHAT) return await teamChatOf(ctx, user);
  const id = ctx.db.normalizeId("chats", chatId);
  const chat = id === null ? null : inTeam(await ctx.db.get("chats", id), user.teamId);
  if (chat === null) return null;
  const mine = await myRow(ctx, chat._id, user._id);
  if (chat.isTeam) return { chat, isTeam: true, mine, since: 0 };
  return mine === null ? null : { chat, isTeam: false, mine, since: mine.since };
}

export async function requireChat(
  ctx: QueryCtx,
  user: Doc<"users">,
  chatId: string
): Promise<OpenChat> {
  const open = await openChat(ctx, user, chatId);
  if (open === null) throw appError("NOT_FOUND", "That chat doesn't exist.");
  return open;
}

/** The same, to change something in it: a team's chat is made the first time. */
export async function requireSavedChat(
  ctx: MutationCtx,
  user: Doc<"users">,
  chatId: string
): Promise<OpenChat & { chat: Doc<"chats"> }> {
  const open = await requireChat(ctx, user, chatId);
  if (open.chat !== null) return { ...open, chat: open.chat };
  const id = await ctx.db.insert("chats", { teamId: user.teamId, isTeam: true });
  const chat = await ctx.db.get("chats", id);
  if (chat === null) throw appError("NOT_FOUND", "That chat doesn't exist.");
  return { ...open, chat };
}

/** Mutes a chat for you, or not. Personal, so it writes no activity entry. */
export async function saveMuted(
  ctx: MutationCtx,
  user: Doc<"users">,
  { chat, mine }: OpenChat & { chat: Doc<"chats"> },
  isMuted: boolean
): Promise<void> {
  if (mine !== null) {
    await ctx.db.patch("chatPeople", mine._id, { isMuted });
    return;
  }
  await ctx.db.insert("chatPeople", {
    teamId: user.teamId,
    chatId: chat._id,
    userId: user._id,
    since: 0,
    isMuted,
  });
}

/** Everyone's rows in a chat: who a group has; in a team's chat, only whoever has muted it. */
export async function rowsOf(ctx: QueryCtx, chatId: Id<"chats">): Promise<Doc<"chatPeople">[]> {
  return await ctx.db
    .query("chatPeople")
    .withIndex("by_chatId_and_userId", (q) => q.eq("chatId", chatId))
    .take(500);
}

/**
 * A group's one admin: who made it. When they can't be (they left, or are deleting their account),
 * it's whoever has been in it longest, someone who can make groups first, so it's never stuck.
 */
export async function adminOf(ctx: QueryCtx, chat: Doc<"chats">): Promise<Id<"users"> | null> {
  if (chat.direct !== undefined) return null;
  if (chat.adminId !== undefined) {
    const admin = await ctx.db.get("users", chat.adminId);
    if (admin?.isActive === true && (await myRow(ctx, chat._id, admin._id)) !== null) {
      return admin._id;
    }
  }
  const rows = (await rowsOf(ctx, chat._id)).sort((a, b) => a._creationTime - b._creationTime);
  let longest: Id<"users"> | null = null;
  for (const { userId } of rows) {
    const person = await ctx.db.get("users", userId);
    if (person?.isActive !== true) continue;
    if (can(person, "people", "manage")) return userId;
    longest ??= userId;
  }
  return longest;
}

/** Who changes its name and picture, and who is in a group: the team's head, or the group's admin. */
export async function chatAdmin(
  ctx: QueryCtx,
  user: Doc<"users">,
  { chat, isTeam }: Pick<OpenChat, "chat" | "isTeam">
): Promise<Id<"users"> | null> {
  if (isTeam || chat === null) return (await loadTeamOf(ctx, user))?.headId ?? null;
  return await adminOf(ctx, chat);
}

/** Takes someone's row out of a group. If they were its admin, someone else now is. */
export async function leaveGroup(
  ctx: MutationCtx,
  chat: Doc<"chats">,
  row: Doc<"chatPeople">,
  done?: { by: Id<"users">; event: ChatEvent }
): Promise<void> {
  const wasAdmin = (await adminOf(ctx, chat)) === row.userId || chat.adminId === row.userId;
  await ctx.db.delete("chatPeople", row._id);
  await queueSync(ctx, chat._id, done);
  if (!wasAdmin) return;
  const next = await adminOf(ctx, { ...chat, adminId: undefined });
  await ctx.db.patch("chats", chat._id, { adminId: next ?? undefined });
}

export async function requireEditable(
  ctx: MutationCtx,
  user: Doc<"users">,
  chatId: string
): Promise<OpenChat & { chat: Doc<"chats"> }> {
  const open = await requireChat(ctx, user, chatId);
  if (open.chat?.direct !== undefined) {
    throw appError("INVALID_ARGUMENT", "This chat is only between the two of you.");
  }
  if ((await chatAdmin(ctx, user, open)) !== user._id) {
    throw appError(
      "FORBIDDEN",
      open.isTeam ? "Only the head can do this." : "Only the group's admin can do this."
    );
  }
  return await requireSavedChat(ctx, user, chatId);
}

export async function nameOfChat(
  ctx: QueryCtx,
  user: Doc<"users">,
  chat: Doc<"chats"> | null
): Promise<string> {
  const other = chat === null ? undefined : otherIn(chat, user._id);
  if (other !== undefined) return (await ctx.db.get("users", other))?.name ?? DELETED_NAME;
  return chat?.name ?? (await loadTeamOf(ctx, user))?.name ?? "Your team";
}

/**
 * An entry for something changed about a chat (never what is written in one: the messages are their
 * own record). A group's is only for whoever is in it.
 */
export async function logChat(
  ctx: MutationCtx,
  user: Doc<"users">,
  chat: Doc<"chats">,
  action:
    | "chat.made"
    | "chat.people_added"
    | "chat.person_removed"
    | "chat.person_left"
    | "chat.renamed"
    | "chat.picture_changed",
  after: Record<string, unknown>
): Promise<void> {
  const people = chat.isTeam ? null : await rowsOf(ctx, chat._id);
  await logActivity(ctx, {
    teamId: chat.teamId,
    actorId: user._id,
    entityType: "chat",
    entityId: chat._id,
    action,
    after: {
      ...after,
      ...(people === null
        ? {}
        : { onlyFor: Object.fromEntries(people.map((person) => [person.userId, true])) }),
    },
  });
}

export const chatUrl = (chat: Doc<"chats">): string =>
  `/chats/${chat.isTeam ? TEAM_CHAT : chat._id}`;

/**
 * Tells everyone else in the chat who hasn't muted it. Never what was written, or by whom: a push can
 * be read on a locked phone, and passes through Expo, Apple and Google.
 */
export async function pushMessage(
  ctx: MutationCtx,
  user: Doc<"users">,
  chat: Doc<"chats">
): Promise<void> {
  const rows = await rowsOf(ctx, chat._id);
  const muted = new Set(rows.filter((row) => row.isMuted).map((row) => row.userId));
  const isDirect = chat.direct !== undefined;
  const people = chat.isTeam
    ? (await loadActivePeople(ctx, chat.teamId)).map((person) => person._id)
    : rows.map((row) => row.userId);
  await queuePush(
    ctx,
    people.filter((id) => !muted.has(id)),
    {
      kind: "chats",
      // Between two people it's from the other one, so their name says it all.
      title: clip(isDirect ? user.name : await nameOfChat(ctx, user, chat)),
      body: "New message",
      url: chatUrl(chat),
    },
    { except: user._id }
  );
}

/**
 * Out of every group: someone deactivated reads none of them again, even once they're back, unless
 * they are added again. (The team's own chat follows the team, and a one-to-one chat waits for them.)
 */
export async function leaveGroups(ctx: MutationCtx, userId: Id<"users">): Promise<void> {
  const rows = await ctx.db
    .query("chatPeople")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .take(CHAT_LIMITS.groups + 1);
  for (const row of rows) {
    const chat = await ctx.db.get("chats", row.chatId);
    if (chat !== null && !chat.isTeam && chat.direct === undefined) {
      await leaveGroup(ctx, chat, row);
    }
  }
}

/** Refuses more groups than someone's list can show. */
export async function checkRoom(ctx: QueryCtx, person: Doc<"users">): Promise<void> {
  const rows = await ctx.db
    .query("chatPeople")
    .withIndex("by_userId", (q) => q.eq("userId", person._id))
    .take(CHAT_LIMITS.groups + 1);
  if (rows.length > CHAT_LIMITS.groups) {
    throw appError("INVALID_ARGUMENT", `${person.name} is in too many chats already.`);
  }
}
