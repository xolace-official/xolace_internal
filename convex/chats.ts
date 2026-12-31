import { v, type Infer } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireAccess, requireAssignableUser, requireUser } from "./lib/auth";
import {
  chatAdmin,
  chatUrl,
  checkRoom,
  directKey,
  leaveGroup,
  logChat,
  nameOfChat,
  openChat,
  otherIn,
  pushMessage,
  queueSync,
  requireEditable,
  requireSavedChat,
  rowsOf,
  saveMuted,
  teamChatOf,
  type OpenChat,
} from "./lib/chats";
import { CHAT_LIMITS, TEAM_CHAT } from "./lib/constants";
import { appError } from "./lib/errors";
import { checkPicture } from "./lib/files";
import { clip, firstName, queuePush } from "./lib/push";
import { streamIsOn } from "./lib/stream";
import { oneLine } from "./lib/tasks";
import { inTeam, loadActivePeople } from "./lib/teams";
import { taskStatusValidator } from "./lib/validators";

/**
 * Chats: the team's own, which everyone on it is in, groups made by whoever manages people, and
 * one-to-one ones, which anyone starts. This side keeps which chats there are, who is in each and
 * what it's called; the messages are on Stream, and the phones talk to it themselves
 * (convex/stream.ts). The rules (who reads and changes one) are in lib/chats.ts. A `chatId` is "team"
 * or a chat's id; a chat you aren't in reads as not there. Calls aren't built yet.
 */

const chatView = v.object({
  id: v.string(),
  /** Its id on Stream; null until someone on the team has opened their chats. */
  streamId: v.union(v.id("chats"), v.null()),
  isTeam: v.boolean(),
  /** A one-to-one chat: who with. It goes by their name and picture. */
  withId: v.union(v.id("users"), v.null()),
  name: v.string(),
  picture: v.union(v.string(), v.null()),
  /** Null: everyone on the team, whoever joins later included. */
  people: v.union(v.null(), v.array(v.id("users"))),
  isMuted: v.boolean(),
  /** You see messages from here on: when you were added to the group. */
  since: v.number(),
  /** Who runs it: the group's admin, or the team's head. */
  adminId: v.union(v.id("users"), v.null()),
  /** That's you: you change its name and picture, and who is in a group. */
  canEdit: v.boolean(),
  /** In the team's own chat, Cadence's welcome to you: when it came, null until you first open it. */
  welcome: v.union(v.null(), v.object({ team: v.string(), at: v.union(v.number(), v.null()) })),
});

async function toChat(
  ctx: QueryCtx,
  user: Doc<"users">,
  open: OpenChat
): Promise<Infer<typeof chatView>> {
  const { chat, isTeam, mine, since } = open;
  const team = isTeam && user.teamId !== undefined ? await ctx.db.get("teams", user.teamId) : null;
  const pictureId = chat?.pictureId ?? team?.logoId;
  const adminId = await chatAdmin(ctx, user, { chat, isTeam });
  return {
    id: isTeam || chat === null ? TEAM_CHAT : chat._id,
    streamId: chat?._id ?? null,
    isTeam,
    withId: (chat === null ? undefined : otherIn(chat, user._id)) ?? null,
    name: await nameOfChat(ctx, user, chat),
    picture: pictureId === undefined ? null : await ctx.storage.getUrl(pictureId),
    people: isTeam || chat === null ? null : (await rowsOf(ctx, chat._id)).map((row) => row.userId),
    isMuted: mine?.isMuted ?? false,
    since,
    adminId,
    canEdit: adminId === user._id,
    welcome: team === null ? null : { team: team.name, at: user.welcomedAt ?? null },
  };
}

/** The chats you're in: the team's first. The app puts the rest in order, by their last message. */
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
    const others = [];
    for (const row of rows) {
      if (row.chatId === team.chat?._id) continue;
      const open = await openChat(ctx, user, row.chatId);
      if (open !== null) others.push(await toChat(ctx, user, open));
    }
    return [await toChat(ctx, user, team), ...others];
  },
});

/**
 * You've opened the team's chat for the first time: Cadence's welcome comes now, and stays there. A
 * personal bookmark, not team data, so it writes no activity entry.
 */
export const welcome = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (user.welcomedAt === undefined) {
      await ctx.db.patch("users", user._id, { welcomedAt: Date.now() });
    }
    return null;
  },
});

/** A task shown in a chat, as it is now. Null if it isn't your team's, or isn't there. */
export const task = query({
  args: { taskId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      id: v.id("tasks"),
      title: v.string(),
      status: taskStatusValidator,
      progress: v.number(),
      ownerId: v.union(v.id("users"), v.null()),
    })
  ),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const id = ctx.db.normalizeId("tasks", args.taskId);
    const task = id === null ? null : inTeam(await ctx.db.get("tasks", id), user.teamId);
    if (task === null) return null;
    const { _id, title, status, progress, ownerId } = task;
    return { id: _id, title, status, progress, ownerId: ownerId ?? null };
  },
});

/**
 * Anyone, with anyone else active on the team: your chat with them, made the first time. It's nobody
 * else's business, so it writes no activity entry.
 */
export const direct = mutation({
  args: { userId: v.id("users") },
  returns: v.id("chats"),
  handler: async (ctx, { userId }) => {
    const user = await requireUser(ctx);
    if (userId === user._id) throw appError("INVALID_ARGUMENT", "Choose someone else.");
    const other = await requireAssignableUser(ctx, userId, user.teamId);
    const key = directKey(user._id, other._id);
    const there = await ctx.db
      .query("chats")
      .withIndex("by_direct", (q) => q.eq("direct", key))
      .unique();
    if (there !== null) return there._id;
    for (const person of [user, other]) await checkRoom(ctx, person);
    const { teamId } = user;
    const chatId = await ctx.db.insert("chats", { teamId, isTeam: false, direct: key });
    for (const person of [user, other]) {
      await ctx.db.insert("chatPeople", {
        teamId,
        chatId,
        userId: person._id,
        since: 0,
        isMuted: false,
      });
    }
    await queueSync(ctx, chatId);
    return chatId;
  },
});

/** Where to send a chat's picture; then `setPicture` with its id. */
export const uploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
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
    await join(ctx, user, chat, [user, ...people]);
    await queueSync(ctx, chatId, { by: user._id, event: { did: "made", people: [] } });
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
    await join(ctx, user, chat, people);
    await queueSync(ctx, chat._id, { by: user._id, event });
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
    await leaveGroup(ctx, chat, row, {
      by: user._id,
      event: { did: "removed", people: [userId] },
    });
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
    if (chat.direct !== undefined) {
      throw appError("INVALID_ARGUMENT", "This chat is only between the two of you.");
    }
    await logChat(ctx, user, chat, "chat.person_left", { name: chat.name });
    await leaveGroup(ctx, chat, mine, { by: user._id, event: { did: "left", people: [] } });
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
  people: readonly Doc<"users">[]
): Promise<void> {
  const at = Date.now();
  for (const person of people) {
    await ctx.db.insert("chatPeople", {
      teamId: chat.teamId,
      chatId: chat._id,
      userId: person._id,
      since: at,
      isMuted: false,
    });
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

/** For `stream.connect`: the caller, their chats Stream may not have right yet, and how it's set up. */
export const getReady = internalMutation({
  args: {},
  returns: v.object({
    userId: v.id("users"),
    chatIds: v.array(v.id("chats")),
    setup: v.union(v.string(), v.null()),
  }),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (!streamIsOn()) return { userId: user._id, chatIds: [], setup: null };
    // The team's every time: whoever has just joined the team isn't in it on Stream yet.
    const team = await requireSavedChat(ctx, user, TEAM_CHAT);
    const chatIds = [team.chat._id];
    const rows = await ctx.db
      .query("chatPeople")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(CHAT_LIMITS.groups + 1);
    for (const { chatId } of rows) {
      const chat = await ctx.db.get("chats", chatId);
      if (chat !== null && !chat.isTeam && chat.isOnStream !== true) chatIds.push(chatId);
    }
    const setup = (await ctx.db.query("chatSetup").first())?.setup ?? null;
    return { userId: user._id, chatIds, setup };
  },
});

export const saveSetup = internalMutation({
  args: { setup: v.string() },
  returns: v.null(),
  handler: async (ctx, { setup }) => {
    const row = await ctx.db.query("chatSetup").first();
    if (row === null) await ctx.db.insert("chatSetup", { setup });
    else await ctx.db.patch("chatSetup", row._id, { setup });
    return null;
  },
});

/** Who should be in a chat on Stream, and from when each may read it (0: all of it). Null: it's gone. */
export const peopleFor = internalQuery({
  args: { chatId: v.id("chats") },
  returns: v.union(v.null(), v.array(v.object({ id: v.id("users"), since: v.number() }))),
  handler: async (ctx, { chatId }) => {
    const chat = await ctx.db.get("chats", chatId);
    if (chat === null) return null;
    if (chat.isTeam) {
      const people = await loadActivePeople(ctx, chat.teamId);
      return people.map((person) => ({ id: person._id, since: 0 }));
    }
    const people = [];
    for (const { userId, since } of await rowsOf(ctx, chatId)) {
      const person = inTeam(await ctx.db.get("users", userId), chat.teamId);
      if (person?.isActive === true) people.push({ id: userId, since });
    }
    return people;
  },
});

export const saveOnStream = internalMutation({
  args: { chatId: v.id("chats") },
  returns: v.null(),
  handler: async (ctx, { chatId }) => {
    const chat = await ctx.db.get("chats", chatId);
    if (chat !== null && chat.isOnStream !== true) {
      await ctx.db.patch("chats", chatId, { isOnStream: true });
    }
    return null;
  },
});

/** Stream says something was written (convex/http.ts): tells the others. Who hears of it is decided here. */
export const heard = internalMutation({
  args: {
    chatId: v.string(),
    userId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("chats", args.chatId);
    const userId = ctx.db.normalizeId("users", args.userId);
    const user = userId === null ? null : await ctx.db.get("users", userId);
    if (id === null || user?.isActive !== true) return null;
    const open = await openChat(ctx, user, id);
    if (open === null || open.chat === null) return null;
    await pushMessage(ctx, user, open.chat);
    return null;
  },
});
