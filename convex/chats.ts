import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { v, type Infer } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireAccess, requireAssignableUser, requireUser } from "./lib/auth";
import {
  chatAdmin,
  chatUrl,
  checkRoom,
  leaveGroup,
  logChat,
  nameOfChat,
  openChat,
  pushMessage,
  requireChat,
  requireEditable,
  requireSavedChat,
  rowsOf,
  saveMuted,
  saveSeen,
  seenAtOf,
  teamChatOf,
  wordsOf,
  type OpenChat,
} from "./lib/chats";
import { CHAT_LIMITS, TEAM_CHAT } from "./lib/constants";
import { appError } from "./lib/errors";
import { checkPicture } from "./lib/files";
import { clip, firstName, queuePush } from "./lib/push";
import { loadActivePeople } from "./lib/teams";
import { cleanText, oneLine, requireTask } from "./lib/tasks";
import { chatEventValidator, reactionValidator, taskStatusValidator } from "./lib/validators";

/**
 * Chats: the team's own, which everyone on it is in, and groups made by whoever manages people. The
 * rules (who reads and changes one) are in lib/chats.ts. A `chatId` is "team" or a group's id; a chat
 * you aren't in reads as not there. A message is never edited; whoever wrote it can take it back for an
 * hour, which leaves a line saying so. Calls aren't built yet.
 */

const messageView = v.object({
  id: v.id("chatMessages"),
  at: v.number(),
  from: v.id("users"),
  text: v.string(),
  /** What it says in one line, a photo or a task included. */
  words: v.string(),
  photo: v.union(v.string(), v.null()),
  /** A task shown in the chat, as it is now. */
  task: v.union(
    v.null(),
    v.object({
      id: v.id("tasks"),
      title: v.string(),
      status: taskStatusValidator,
      ownerId: v.union(v.id("users"), v.null()),
    })
  ),
  /** They took it back: nothing of it is left. */
  isDeleted: v.boolean(),
  /** Not words, but something `from` did: made the group, added people, took someone out or left. */
  event: v.union(chatEventValidator, v.null()),
  /** The message it answers. */
  answers: v.union(v.null(), v.object({ from: v.id("users"), text: v.string() })),
  reactions: v.array(v.object({ userId: v.id("users"), as: reactionValidator })),
});

const chatView = v.object({
  id: v.string(),
  isTeam: v.boolean(),
  name: v.string(),
  picture: v.union(v.string(), v.null()),
  /** Null: everyone on the team, whoever joins later included. */
  people: v.union(v.null(), v.array(v.id("users"))),
  isMuted: v.boolean(),
  /** Messages from others since you last looked, up to `CHAT_LIMITS.unread`. */
  unread: v.number(),
  /** Who runs it: the group's admin, or the team's head. */
  adminId: v.union(v.id("users"), v.null()),
  /** That's you: you change its name and picture, and who is in a group. */
  canEdit: v.boolean(),
  last: v.union(messageView, v.null()),
});

async function toMessage(
  ctx: QueryCtx,
  row: Doc<"chatMessages">,
  since: number
): Promise<Infer<typeof messageView>> {
  const answered = row.replyTo === undefined ? null : await ctx.db.get("chatMessages", row.replyTo);
  const task = row.taskId === undefined ? null : await ctx.db.get("tasks", row.taskId);
  return {
    id: row._id,
    at: row._creationTime,
    from: row.userId,
    text: row.text,
    words: await wordsOf(ctx, row),
    task:
      task === null
        ? null
        : { id: task._id, title: task.title, status: task.status, ownerId: task.ownerId ?? null },
    isDeleted: row.deletedAt !== undefined,
    photo: row.photoId === undefined ? null : await ctx.storage.getUrl(row.photoId),
    event: row.event ?? null,
    // From before they were in the group: not theirs to read, quoted or not.
    answers:
      answered === null || answered._creationTime < since
        ? null
        : { from: answered.userId, text: await wordsOf(ctx, answered) },
    reactions: row.reactions ?? [],
  };
}

const messagesOf = (ctx: QueryCtx, chatId: Id<"chats">, since: number) =>
  ctx.db
    .query("chatMessages")
    .withIndex("by_chatId", (q) => q.eq("chatId", chatId).gte("_creationTime", since));

async function toChat(
  ctx: QueryCtx,
  user: Doc<"users">,
  open: OpenChat
): Promise<Infer<typeof chatView>> {
  const { chat, isTeam, mine, since } = open;
  const last = chat === null ? null : await messagesOf(ctx, chat._id, since).order("desc").first();
  let unread = 0;
  if (chat !== null) {
    const seenAt = await seenAtOf(ctx, user, { ...open, chat });
    const newer = await ctx.db
      .query("chatMessages")
      .withIndex("by_chatId", (q) => q.eq("chatId", chat._id).gt("_creationTime", seenAt))
      .take(CHAT_LIMITS.unread);
    unread = newer.filter((row) => row.userId !== user._id).length;
  }
  const team = isTeam && user.teamId !== undefined ? await ctx.db.get("teams", user.teamId) : null;
  const pictureId = chat?.pictureId ?? team?.logoId;
  const adminId = await chatAdmin(ctx, user, { chat, isTeam });
  return {
    id: isTeam || chat === null ? TEAM_CHAT : chat._id,
    isTeam,
    name: await nameOfChat(ctx, user, chat),
    picture: pictureId === undefined ? null : await ctx.storage.getUrl(pictureId),
    people: isTeam || chat === null ? null : (await rowsOf(ctx, chat._id)).map((row) => row.userId),
    isMuted: mine?.isMuted ?? false,
    unread,
    adminId,
    canEdit: adminId === user._id,
    last: last === null ? null : await toMessage(ctx, last, since),
  };
}

/** The chats you're in: the team's first, then the last one written in. */
export const list = query({
  args: {},
  returns: v.array(chatView),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const team = await teamChatOf(ctx, user);
    const rows = await ctx.db
      .query("chatPeople")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(CHAT_LIMITS.groups + 1);
    const groups = [];
    for (const row of rows) {
      if (row.chatId === team.chat?._id) continue;
      const open = await openChat(ctx, user, row.chatId);
      if (open !== null) groups.push(await toChat(ctx, user, open));
    }
    groups.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
    return [await toChat(ctx, user, team), ...groups];
  },
});

/** What's written in one, the newest first, a page at a time. Nothing if you aren't in it. */
export const messages = query({
  args: { chatId: v.string(), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(messageView),
  handler: async (ctx, { chatId, paginationOpts }) => {
    const user = await requireUser(ctx);
    const open = await openChat(ctx, user, chatId);
    if (open === null || open.chat === null) return { page: [], isDone: true, continueCursor: "" };
    const { since } = open;
    const result = await messagesOf(ctx, open.chat._id, since)
      .order("desc")
      .paginate(paginationOpts);
    const page = [];
    for (const row of result.page) page.push(await toMessage(ctx, row, since));
    return { ...result, page };
  },
});

/** Where to send a photo's file, or a chat's picture; then `send` or `setPicture` with its id. */
export const uploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Anyone in it: writes in it (words, a photo, a task), or answers a message. */
export const send = mutation({
  args: {
    chatId: v.string(),
    text: v.string(),
    photoId: v.optional(v.id("_storage")),
    taskId: v.optional(v.id("tasks")),
    replyTo: v.optional(v.id("chatMessages")),
  },
  returns: v.null(),
  handler: async (ctx, { chatId, photoId, taskId, replyTo, ...args }) => {
    const user = await requireUser(ctx);
    const open = await requireSavedChat(ctx, user, chatId);
    const text = cleanText(args.text, "Your message", {
      required: photoId === undefined && taskId === undefined,
      max: CHAT_LIMITS.text,
    });
    if (photoId !== undefined) await checkPicture(ctx, photoId);
    if (taskId !== undefined) await requireTask(ctx, taskId, user.teamId);
    if (replyTo !== undefined) {
      const answered = await ctx.db.get("chatMessages", replyTo);
      if (answered?.chatId !== open.chat._id || !isThere(answered, open)) {
        throw appError("NOT_FOUND", "That message isn't in this chat.");
      }
    }
    const row = await write(ctx, user, open.chat, { text, photoId, taskId, replyTo });
    await saveSeen(ctx, user._id, open.chat, row._creationTime);
    await pushMessage(ctx, user, open.chat, await wordsOf(ctx, row));
    return null;
  },
});

/** Written since they were in it, and not taken back. */
const isThere = (row: Doc<"chatMessages">, { since }: Pick<OpenChat, "since">): boolean =>
  row._creationTime >= since && row.deletedAt === undefined;

/** Whoever wrote it, for `CHAT_LIMITS.deleteMinutes`: takes it back for everyone, its photo too. */
export const remove = mutation({
  args: { messageId: v.id("chatMessages") },
  returns: v.null(),
  handler: async (ctx, { messageId }) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get("chatMessages", messageId);
    const open = row === null ? null : await openChat(ctx, user, row.chatId);
    if (row === null || open === null || !isThere(row, open)) {
      throw appError("NOT_FOUND", "That message doesn't exist.");
    }
    if (row.userId !== user._id || row.event !== undefined) {
      throw appError("FORBIDDEN", "You can only delete what you wrote.");
    }
    const now = Date.now();
    if (now - row._creationTime > CHAT_LIMITS.deleteMinutes * 60_000) {
      throw appError("INVALID_ARGUMENT", "You can delete a message for an hour after sending it.");
    }
    if (row.photoId !== undefined) await ctx.storage.delete(row.photoId);
    await ctx.db.patch("chatMessages", messageId, {
      text: "",
      photoId: undefined,
      taskId: undefined,
      reactions: undefined,
      deletedAt: now,
    });
    return null;
  },
});

/** For whoever wrote it: who has read it, and who hasn't yet. Null if it isn't theirs. */
export const seenBy = query({
  args: { messageId: v.id("chatMessages") },
  returns: v.union(
    v.null(),
    v.object({ seen: v.array(v.id("users")), waiting: v.array(v.id("users")) })
  ),
  handler: async (ctx, { messageId }) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get("chatMessages", messageId);
    const open = row === null ? null : await openChat(ctx, user, row.chatId);
    if (row === null || open === null || !isThere(row, open) || row.userId !== user._id)
      return null;
    const rows = new Map((await rowsOf(ctx, row.chatId)).map((one) => [one.userId, one]));
    const read = await ctx.db
      .query("chatSeen")
      .withIndex("by_chatId_and_userId", (q) => q.eq("chatId", row.chatId))
      .take(500);
    const readTo = new Map(read.map((one) => [one.userId, one.at]));
    const team = await loadActivePeople(ctx, user.teamId);
    const seen: Id<"users">[] = [];
    const waiting: Id<"users">[] = [];
    for (const person of team) {
      const theirs = rows.get(person._id);
      if (person._id === user._id || (!open.isTeam && theirs === undefined)) continue;
      // Not there yet when it was written: it isn't waiting for them.
      if ((theirs?.since ?? 0) > row._creationTime || person._creationTime > row._creationTime) {
        continue;
      }
      const at = readTo.get(person._id) ?? theirs?.seenAt ?? 0;
      (at >= row._creationTime ? seen : waiting).push(person._id);
    }
    return { seen, waiting };
  },
});

/** Adds a message, and gives it back. */
async function write(
  ctx: MutationCtx,
  user: Doc<"users">,
  chat: Doc<"chats">,
  message: Pick<Doc<"chatMessages">, "text" | "photoId" | "taskId" | "replyTo" | "event">
): Promise<Doc<"chatMessages">> {
  const id = await ctx.db.insert("chatMessages", {
    teamId: chat.teamId,
    chatId: chat._id,
    userId: user._id,
    ...message,
  });
  const row = await ctx.db.get("chatMessages", id);
  if (row === null) throw appError("NOT_FOUND", "That message doesn't exist.");
  return row;
}

/** Anyone in it: your one reaction to a message, or null to take it back. */
export const react = mutation({
  args: { messageId: v.id("chatMessages"), as: v.union(reactionValidator, v.null()) },
  returns: v.null(),
  handler: async (ctx, { messageId, as }) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get("chatMessages", messageId);
    const open = row === null ? null : await openChat(ctx, user, row.chatId);
    if (row === null || open === null || !isThere(row, open)) {
      throw appError("NOT_FOUND", "That message doesn't exist.");
    }
    const others = (row.reactions ?? []).filter((reaction) => reaction.userId !== user._id);
    await ctx.db.patch("chatMessages", messageId, {
      reactions: as === null ? others : [...others, { userId: user._id, as }],
    });
    return null;
  },
});

/** You've read it up to its newest message. */
export const markSeen = mutation({
  args: { chatId: v.string() },
  returns: v.null(),
  handler: async (ctx, { chatId }) => {
    const user = await requireUser(ctx);
    const open = await requireChat(ctx, user, chatId);
    const { chat } = open;
    if (chat === null) return null;
    const last = await messagesOf(ctx, chat._id, open.since).order("desc").first();
    if (last !== null && last._creationTime > (await seenAtOf(ctx, user, { ...open, chat }))) {
      await saveSeen(ctx, user._id, chat, last._creationTime);
    }
    return null;
  },
});

/** Yours alone: no notifications from it. */
export const setMuted = mutation({
  args: { chatId: v.string(), isMuted: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { chatId, isMuted }) => {
    const user = await requireUser(ctx);
    await saveMuted(ctx, user, await requireSavedChat(ctx, user, chatId), isMuted);
    return null;
  },
});

export const rename = mutation({
  args: { chatId: v.string(), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { chatId, ...args }) => {
    const user = await requireUser(ctx);
    const { chat } = await requireEditable(ctx, user, chatId);
    const name = cleanName(args.name);
    const was = await nameOfChat(ctx, user, chat);
    if (name === was) return null;
    await ctx.db.patch("chats", chat._id, { name });
    await logChat(ctx, user, chat, "chat.renamed", { name, was });
    return null;
  },
});

/** An uploaded file becomes its picture; null: none (the team's own goes back to its logo). */
export const setPicture = mutation({
  args: { chatId: v.string(), storageId: v.union(v.id("_storage"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { chatId, storageId }) => {
    const user = await requireUser(ctx);
    const { chat } = await requireEditable(ctx, user, chatId);
    if (storageId !== null) await checkPicture(ctx, storageId);
    else if (chat.pictureId === undefined) return null;
    if (chat.pictureId !== undefined) await ctx.storage.delete(chat.pictureId);
    await ctx.db.patch("chats", chat._id, { pictureId: storageId ?? undefined });
    const name = await nameOfChat(ctx, user, chat);
    await logChat(ctx, user, chat, "chat.picture_changed", { name, isRemoved: storageId === null });
    return null;
  },
});

function cleanName(value: string): string {
  const name = oneLine(value, "The name", CHAT_LIMITS.name);
  if (name === "") throw appError("INVALID_ARGUMENT", "Give it a name.");
  return name;
}

/** Whoever manages people: a group, with them in it as its admin. Gives back its id. */
export const make = mutation({
  args: { name: v.string(), people: v.array(v.id("users")) },
  returns: v.id("chats"),
  handler: async (ctx, args) => {
    const user = await requireAccess(ctx, "people", "manage");
    const name = cleanName(args.name);
    const people = await newPeople(ctx, user, args.people, [user._id]);
    await checkRoom(ctx, user);
    const chatId = await ctx.db.insert("chats", {
      teamId: user.teamId,
      isTeam: false,
      name,
      adminId: user._id,
    });
    const chat = await ctx.db.get("chats", chatId);
    if (chat === null) throw appError("NOT_FOUND", "That chat doesn't exist.");
    const made = await write(ctx, user, chat, { text: "", event: { did: "made", people: [] } });
    const at = made._creationTime;
    await join(ctx, user, chat, [user], at, true);
    await join(ctx, user, chat, people, at);
    await logChat(ctx, user, chat, "chat.made", { name });
    return chatId;
  },
});

/** The group's admin: more people. They see it from now on. */
export const addPeople = mutation({
  args: { chatId: v.string(), people: v.array(v.id("users")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const open = await requireEditable(ctx, user, args.chatId);
    const { chat } = open;
    if (chat.isTeam) {
      throw appError("INVALID_ARGUMENT", "Everyone on the team is in this chat already.");
    }
    const already = (await rowsOf(ctx, chat._id)).map((row) => row.userId);
    const people = await newPeople(ctx, user, args.people, already);
    const event = { did: "added" as const, people: people.map((person) => person._id) };
    const { _creationTime: at } = await write(ctx, user, chat, { text: "", event });
    await join(ctx, user, chat, people, at);
    await logChat(ctx, user, chat, "chat.people_added", {
      name: chat.name,
      people: people.map((person) => person.name),
    });
    return null;
  },
});

/** The group's admin: takes someone else out. They can't read any of it after. */
export const removePerson = mutation({
  args: { chatId: v.string(), userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { chatId, userId }) => {
    const user = await requireUser(ctx);
    const { chat } = await requireEditable(ctx, user, chatId);
    if (chat.isTeam) {
      throw appError("INVALID_ARGUMENT", "Everyone on the team is in this chat.");
    }
    if (userId === user._id) throw appError("INVALID_ARGUMENT", "Leave the group instead.");
    const row = (await rowsOf(ctx, chat._id)).find((one) => one.userId === userId);
    if (row === undefined) throw appError("NOT_FOUND", "They aren't in this group.");
    await leaveGroup(ctx, chat, row);
    await write(ctx, user, chat, { text: "", event: { did: "removed", people: [userId] } });
    const person = await ctx.db.get("users", userId);
    await logChat(ctx, user, chat, "chat.person_removed", {
      name: chat.name,
      person: person?.name,
    });
    return null;
  },
});

/** Anyone in a group: out of it. Its admin leaving makes someone else the admin (lib/chats.ts). */
export const leave = mutation({
  args: { chatId: v.string() },
  returns: v.null(),
  handler: async (ctx, { chatId }) => {
    const user = await requireUser(ctx);
    const { chat, mine, isTeam } = await requireSavedChat(ctx, user, chatId);
    if (isTeam || mine === null) {
      throw appError("INVALID_ARGUMENT", "Everyone on the team is in this chat.");
    }
    await write(ctx, user, chat, { text: "", event: { did: "left", people: [] } });
    await logChat(ctx, user, chat, "chat.person_left", { name: chat.name });
    await leaveGroup(ctx, chat, mine);
    return null;
  },
});

/** The people chosen who aren't in it yet: on the team, active, and with room for one more group. */
async function newPeople(
  ctx: QueryCtx,
  user: Doc<"users">,
  chosen: readonly Id<"users">[],
  already: readonly Id<"users">[]
): Promise<Doc<"users">[]> {
  const ids = [...new Set(chosen)].filter((id) => !already.includes(id));
  if (ids.length === 0) throw appError("INVALID_ARGUMENT", "Choose who is in it.");
  if (ids.length + already.length > CHAT_LIMITS.people) {
    throw appError("INVALID_ARGUMENT", `A group can have up to ${CHAT_LIMITS.people} people.`);
  }
  const people = [];
  for (const id of ids) {
    const person = await requireAssignableUser(ctx, id, user.teamId);
    await checkRoom(ctx, person);
    people.push(person);
  }
  return people;
}

async function join(
  ctx: MutationCtx,
  user: Doc<"users">,
  chat: Doc<"chats">,
  people: readonly Doc<"users">[],
  at: number,
  hasSeen = false
): Promise<void> {
  for (const person of people) {
    await ctx.db.insert("chatPeople", {
      teamId: chat.teamId,
      chatId: chat._id,
      userId: person._id,
      since: at,
      isMuted: false,
    });
    // Just before being added, so that shows as new.
    await saveSeen(ctx, person._id, chat, hasSeen ? at : at - 1);
  }
  await queuePush(
    ctx,
    people,
    {
      kind: "chats",
      title: clip(chat.name ?? "A new group"),
      body: `${firstName(user)} added you to this group`,
      url: chatUrl(chat),
    },
    { except: user._id }
  );
}
