import { paginationOptsValidator } from "convex/server";
import { v, type Infer } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  env,
  internalMutation,
  internalQuery,
  type ActionCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireHead } from "./lib/auth";
import { nameOfChat, openChat, teamChatOf } from "./lib/chats";
import { CHAT_LIMITS } from "./lib/constants";
import {
  callStream,
  CHAT_TYPE,
  kindOf,
  streamIsOn,
  streamTime,
  taskOf,
  type StreamMessage,
} from "./lib/stream";
import { teamCopyPage, type CopyRow } from "./lib/teamCopyPage";
import { loadUserDirectory } from "./lib/views";

/**
 * A copy of everything a team wrote on Cadence, for its head: one page to read, print or keep
 * (lib/teamCopyPage.ts). It works while the team is paused or closing too, when it's needed most.
 * The page is a file with a long random address (convex/http.ts → /copy/), handed only to the head
 * and deleted after an hour.
 */

export const COPY_HOURS = 1;

const TABLES = [
  "features",
  "tasks",
  "talks",
  "talkPoints",
  "dailyLogs",
  "comments",
  "feedback",
  "feedbackReplies",
  "chatMessages",
] as const;
const tableValidator = v.union(
  v.literal("features"),
  v.literal("tasks"),
  v.literal("talks"),
  v.literal("talkPoints"),
  v.literal("dailyLogs"),
  v.literal("comments"),
  v.literal("feedback"),
  v.literal("feedbackReplies"),
  v.literal("chatMessages")
);
type Table = (typeof TABLES)[number];
const STATES = ["active", "paused", "closing"] as const;

/** Makes the copy and answers with where to open it. */
export const make = action({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const team: { name: string; about: string; people: { name: string; does: string }[] } =
      await ctx.runQuery(internal.teamCopy.about, {});
    const rows = {} as Record<Table, CopyRow[]>;
    for (const table of TABLES) rows[table] = await readAll(ctx, table);
    if (streamIsOn()) rows.chatMessages.push(...(await readChats(ctx)));
    const html = teamCopyPage({ ...team, madeAt: Date.now(), ...rows });
    const copyId = await ctx.storage.store(new Blob([html], { type: "text/html; charset=utf-8" }));
    await ctx.runMutation(internal.teamCopy.save, { copyId });
    return `${env.CONVEX_SITE_URL}/copy/${copyId}`;
  },
});

async function readAll(ctx: ActionCtx, table: Table): Promise<CopyRow[]> {
  const rows: CopyRow[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page: { rows: CopyRow[]; isDone: boolean; cursor: string } = await ctx.runQuery(
      internal.teamCopy.part,
      { table, paginationOpts: { numItems: 300, cursor } }
    );
    rows.push(...page.rows);
    if (page.isDone) return rows;
    cursor = page.cursor;
  }
}

/** What the head can read on Stream: the team's chat, and the ones they're in. */
async function readChats(ctx: ActionCtx): Promise<CopyRow[]> {
  const { chats, names }: Infer<typeof chatsValidator> = await ctx.runQuery(
    internal.teamCopy.chatsToRead,
    {}
  );
  const rows: CopyRow[] = [];
  for (const { id, name, since } of chats) {
    const found: CopyRow[] = [];
    let before: string | undefined;
    for (;;) {
      const { messages } = await callStream<{ messages: StreamMessage[] }>(
        "GET",
        `/chat/channels/${CHAT_TYPE}/${id}`,
        undefined,
        {
          state: "true",
          messages_limit: "200",
          ...(before === undefined ? {} : { messages_id_lt: before }),
        }
      );
      const page = messages.flatMap((message): CopyRow[] => {
        const at = streamTime(message.created_at);
        if (message.type === "system" || at < since) return [];
        const words =
          message.type === "deleted"
            ? ["(deleted)"]
            : [
                message.text ?? "",
                kindOf(message) === "" ? "" : `(${kindOf(message).toLowerCase()})`,
                taskOf(message) === undefined ? "" : "(a task)",
              ];
        const text = words.filter(Boolean).join(" ");
        return [
          { chatId: id, chat: name, who: names[message.user?.id ?? ""] ?? "Someone", text, at },
        ];
      });
      found.unshift(...page);
      if (messages.length < 200 || messages[0].id === before) break;
      before = messages[0].id;
    }
    rows.push(...found);
  }
  return rows;
}

const chatsValidator = v.object({
  chats: v.array(v.object({ id: v.id("chats"), name: v.string(), since: v.number() })),
  names: v.record(v.string(), v.string()),
});
export const chatsToRead = internalQuery({
  args: {},
  returns: chatsValidator,
  handler: async (ctx) => {
    const { user, team } = await requireHead(ctx, STATES);
    const own = (await teamChatOf(ctx, user)).chat;
    const rows = await ctx.db
      .query("chatPeople")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(CHAT_LIMITS.groups + 1);
    const ids = new Set(rows.map((row) => row.chatId));
    if (own !== null) ids.add(own._id);
    const chats = [];
    for (const id of ids) {
      const open = await openChat(ctx, user, id);
      if (open?.chat?.isOnStream !== true) continue;
      chats.push({ id, name: await nameOfChat(ctx, user, open.chat), since: open.since });
    }
    const people = await loadUserDirectory(ctx, team._id);
    const names = Object.fromEntries([...people].map(([id, { name }]) => [id, name]));
    return { chats, names };
  },
});

export const about = internalQuery({
  args: {},
  returns: v.object({
    name: v.string(),
    about: v.string(),
    people: v.array(v.object({ name: v.string(), does: v.string() })),
  }),
  handler: async (ctx) => {
    const { team } = await requireHead(ctx, STATES);
    const people = await ctx.db
      .query("users")
      .withIndex("by_teamId_and_isActive", (q) => q.eq("teamId", team._id))
      .take(500);
    return {
      name: team.name,
      about: team.about ?? "",
      people: people.map((person) => ({ name: person.name, does: person.title })),
    };
  },
});

/** One page of one kind of thing, as the copy shows it (names in place of ids). */
export const part = internalQuery({
  args: { table: tableValidator, paginationOpts: paginationOptsValidator },
  returns: v.object({
    rows: v.array(v.record(v.string(), v.union(v.string(), v.number(), v.array(v.string())))),
    isDone: v.boolean(),
    cursor: v.string(),
  }),
  handler: async (ctx, { table, paginationOpts }) => {
    const { team } = await requireHead(ctx, STATES);
    const page = await pageOf(ctx, table, team, paginationOpts);
    const names = await loadUserDirectory(ctx, team._id);
    const name = (id: Id<"users"> | undefined) =>
      id === undefined ? "" : (names.get(id)?.name ?? "Someone");
    return {
      rows: page.page.map((row) => toCopyRow(row, name)),
      isDone: page.isDone,
      cursor: page.continueCursor,
    };
  },
});

type Paging = { numItems: number; cursor: string | null };
type Row =
  | { table: "features"; doc: Doc<"features"> }
  | { table: "tasks"; doc: Doc<"tasks"> }
  | { table: "talks"; doc: Doc<"talks"> }
  | { table: "talkPoints"; doc: Doc<"talkPoints"> }
  | { table: "dailyLogs"; doc: Doc<"dailyLogs"> }
  | { table: "comments"; doc: Doc<"activity"> }
  | { table: "feedback"; doc: Doc<"feedback"> }
  | { table: "feedbackReplies"; doc: Doc<"feedbackReplies"> }
  | { table: "chatMessages"; doc: Doc<"chatMessages">; chat: string };

async function pageOf(ctx: QueryCtx, table: Table, team: Doc<"teams">, paging: Paging) {
  const teamId = team._id;
  // What other people wrote to each other isn't the head's to read here either.
  const isHeads = (row: Doc<"feedback">) =>
    team.headId !== undefined &&
    (row.userId === team.headId || row.forUserIds?.includes(team.headId) === true);
  const tagged = <T, R>(
    result: { page: T[]; isDone: boolean; continueCursor: string },
    to: (doc: T) => R
  ) => ({
    ...result,
    page: result.page.map(to),
  });
  switch (table) {
    case "features":
      return tagged(
        await ctx.db
          .query("features")
          .withIndex("by_teamId_and_deadline", (q) => q.eq("teamId", teamId))
          .paginate(paging),
        (doc): Row => ({ table, doc })
      );
    case "tasks":
      return tagged(
        await ctx.db
          .query("tasks")
          .withIndex("by_teamId_and_status_and_deadline", (q) => q.eq("teamId", teamId))
          .paginate(paging),
        (doc): Row => ({ table, doc })
      );
    case "talks":
      return tagged(
        await ctx.db
          .query("talks")
          .withIndex("by_teamId_and_date", (q) => q.eq("teamId", teamId))
          .order("desc")
          .paginate(paging),
        (doc): Row => ({ table, doc })
      );
    case "talkPoints":
      return tagged(
        await ctx.db
          .query("talkPoints")
          .withIndex("by_teamId_and_status_and_firstDate", (q) => q.eq("teamId", teamId))
          .paginate(paging),
        (doc): Row => ({ table, doc })
      );
    case "dailyLogs":
      return tagged(
        await ctx.db
          .query("dailyLogs")
          .withIndex("by_teamId_and_date", (q) => q.eq("teamId", teamId))
          .order("desc")
          .paginate(paging),
        (doc): Row => ({ table, doc })
      );
    case "feedback": {
      const result = await ctx.db
        .query("feedback")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .order("desc")
        .paginate(paging);
      return tagged({ ...result, page: result.page.filter(isHeads) }, (doc): Row => ({
        table,
        doc,
      }));
    }
    case "feedbackReplies": {
      const result = await ctx.db
        .query("feedbackReplies")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .paginate(paging);
      const mine = [];
      for (const doc of result.page) {
        const parent = await ctx.db.get("feedback", doc.feedbackId);
        if (parent !== null && isHeads(parent)) mine.push(doc);
      }
      return tagged({ ...result, page: mine }, (doc): Row => ({ table, doc }));
    }
    case "chatMessages": {
      // The team's own chat, and what the head can read in the groups they're in.
      const head = team.headId === undefined ? null : await ctx.db.get("users", team.headId);
      const result = await ctx.db
        .query("chatMessages")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .paginate(paging);
      const page: Row[] = [];
      const opened = new Map<Id<"chats">, Awaited<ReturnType<typeof openChat>>>();
      for (const doc of result.page) {
        if (head === null || doc.event !== undefined) continue;
        if (!opened.has(doc.chatId)) {
          opened.set(doc.chatId, await openChat(ctx, head, doc.chatId));
        }
        const open = opened.get(doc.chatId) ?? null;
        if (open === null || doc._creationTime < open.since) continue;
        page.push({ table, doc, chat: open.chat?.name ?? team.name });
      }
      return { ...result, page };
    }
    case "comments": {
      // Comments live on the activity log (convex/comments.ts).
      const result = await ctx.db
        .query("activity")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .paginate(paging);
      return tagged(
        { ...result, page: result.page.filter((entry) => entry.action === "comment.added") },
        (doc): Row => ({ table, doc })
      );
    }
  }
}

function toCopyRow(row: Row, name: (id: Id<"users"> | undefined) => string): CopyRow {
  switch (row.table) {
    case "features": {
      const { _id, title, description, expectedResult, deadline, status } = row.doc;
      return { id: _id, title, description, expectedResult, deadline, status };
    }
    case "tasks": {
      const task = row.doc;
      return {
        id: task._id,
        featureId: task.featureId,
        title: task.title,
        description: task.description,
        doneWhen: task.acceptanceCriteria,
        owner: name(task.ownerId),
        status: task.status,
        progress: task.progress,
        ...(task.deadline === undefined ? {} : { deadline: task.deadline }),
      };
    }
    case "talks":
      return { id: row.doc._id, title: row.doc.title, date: row.doc.date };
    case "talkPoints": {
      const point = row.doc;
      return {
        talkId: point.talkId,
        text: point.text,
        who: point.forUserId === undefined ? "Everyone" : name(point.forUserId),
        status: point.status,
        note: point.note ?? "",
      };
    }
    case "dailyLogs": {
      const { userId, date, done, next, blockers } = row.doc;
      return { who: name(userId), date, done, next: next ?? "", blockers: blockers ?? "" };
    }
    case "feedback": {
      const { _id, userId, text, _creationTime } = row.doc;
      return { id: _id, who: name(userId), text, at: _creationTime };
    }
    case "feedbackReplies": {
      const { feedbackId, userId, text, _creationTime } = row.doc;
      return { feedbackId, who: name(userId), text, at: _creationTime };
    }
    case "chatMessages": {
      const { chatId, userId, text, photoId, taskId, deletedAt, _creationTime } = row.doc;
      const words = [
        deletedAt === undefined ? text : "(deleted)",
        photoId === undefined ? "" : "(a photo)",
        taskId === undefined ? "" : "(a task)",
      ]
        .filter(Boolean)
        .join(" ");
      return { chatId, chat: row.chat, who: name(userId), text: words, at: _creationTime };
    }
    case "comments": {
      const { actorId, taskId, after, timestamp } = row.doc;
      const body = (after as { body?: unknown } | undefined)?.body;
      return {
        who: name(actorId),
        taskId: taskId ?? "",
        body: typeof body === "string" ? body : "",
        at: timestamp,
      };
    }
  }
}

/** Keeps the copy just made, in place of the last one, and deletes it after an hour. */
export const save = internalMutation({
  args: { copyId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { copyId }) => {
    const { team } = await requireHead(ctx, STATES);
    if (team.copyId !== undefined) await ctx.storage.delete(team.copyId);
    await ctx.db.patch("teams", team._id, { copyId, copyAt: Date.now() });
    await ctx.scheduler.runAfter(COPY_HOURS * 60 * 60 * 1000, internal.teamCopy.forget, { copyId });
    return null;
  },
});

async function teamWithCopy(ctx: QueryCtx, copyId: Id<"_storage">) {
  return await ctx.db
    .query("teams")
    .withIndex("by_copyId", (q) => q.eq("copyId", copyId))
    .unique();
}

export const forget = internalMutation({
  args: { copyId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { copyId }) => {
    const team = await teamWithCopy(ctx, copyId);
    if (team === null) return null; // a newer copy already took its place
    await ctx.storage.delete(copyId);
    await ctx.db.patch("teams", team._id, { copyId: undefined, copyAt: undefined });
    return null;
  },
});

/** For /copy/<id>: the file, only if it's a team's current copy (any other file reads as missing). */
export const find = internalQuery({
  args: { id: v.string() },
  returns: v.union(v.null(), v.id("_storage")),
  handler: async (ctx, { id }) => {
    const copyId = ctx.db.system.normalizeId("_storage", id);
    if (copyId === null) return null;
    return (await teamWithCopy(ctx, copyId)) === null ? null : copyId;
  },
});
