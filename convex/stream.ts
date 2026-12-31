import { v, type Infer } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, env, internalAction, type ActionCtx } from "./_generated/server";
import { CHAT_LIMITS } from "./lib/constants";
import { appError } from "./lib/errors";
import {
  APP_GRANTS,
  callStream,
  CHAT_TYPE,
  MEMBER_GRANTS,
  personToken,
  SETUP_VERSION,
  STREAM_OWNER,
  StreamError,
  streamIsOn,
} from "./lib/stream";
import { chatEventValidator } from "./lib/validators";

/**
 * Keeps Stream in step with the chats here (convex/chats.ts), and lets phones into it. Everything that
 * changes a chat queues `sync`, which makes Stream's list of who is in it the same as ours; the phones
 * can't change that list. `connect` first makes sure Stream is locked down the way we need
 * (`setUp`): without that nobody gets in.
 */

/** Something done in a group, for its line in the chat. The id makes a repeat of it count once. */
export const queuedEventValidator = v.object({
  id: v.string(),
  by: v.id("users"),
  event: chatEventValidator,
});
type QueuedEvent = Infer<typeof queuedEventValidator>;

const connectionValidator = v.union(
  // Chats aren't switched on here.
  v.null(),
  v.object({ key: v.string(), token: v.string(), userId: v.id("users") })
);

/** Lets the caller's phone into Stream for an hour; it asks again when that's up. */
export const connect = action({
  args: {},
  returns: connectionValidator,
  handler: async (ctx): Promise<Infer<typeof connectionValidator>> => {
    const {
      userId,
      chatIds,
      setup,
    }: {
      userId: Id<"users">;
      chatIds: Id<"chats">[];
      setup: string | null;
    } = await ctx.runMutation(internal.chats.getReady, {});
    if (!streamIsOn()) return null;
    try {
      const wanted = `${env.STREAM_API_KEY}/${SETUP_VERSION}`;
      if (setup !== wanted) {
        await setUp();
        await ctx.runMutation(internal.chats.saveSetup, { setup: wanted });
      }
      await addPeople([userId]);
      for (const chatId of chatIds) await makeSame(ctx, chatId);
    } catch (error) {
      console.error("Couldn't get chats ready", error);
      throw appError("UNAVAILABLE", "Chats can't be reached just now. Try again in a moment.");
    }
    return { ...(await personToken(userId)), userId };
  },
});

type ChannelType = {
  name: string;
  automod?: string;
  automod_behavior?: string;
  max_message_length?: number;
  grants?: Record<string, string[]>;
};
type Hook = { hook_type?: string; webhook_url?: string } & Record<string, unknown>;

/** Locks Stream down and has it tell us of new messages. Safe to run again. */
async function setUp(): Promise<void> {
  const { permissions } = await callStream<{ permissions: { id: string }[] }>(
    "GET",
    "/permissions"
  );
  const known = new Set(permissions.map(({ id }) => id));
  const ofMember = MEMBER_GRANTS.filter((grant) => known.has(grant));
  const ofApp = APP_GRANTS.filter((grant) => known.has(grant));
  // Nobody but those in a chat can do anything in it, and only what's in `MEMBER_GRANTS`.
  const wanted: Record<string, string[]> = {
    anonymous: [],
    guest: [],
    user: [],
    channel_member: ofMember,
  };
  const { app } = await callStream<{ app: { event_hooks?: Hook[] } }>("GET", "/app");
  const url = `${env.CONVEX_SITE_URL}/stream`;
  await callStream("PATCH", "/app", {
    disable_auth_checks: false,
    disable_permissions_checks: false,
    guest_user_creation_disabled: true,
    // Outside a chat, next to nothing: above all not looking up people, who may be on another team.
    grants: { anonymous: [], guest: [], user: ofApp },
    // The whole list is replaced, so whatever else was there goes back in.
    event_hooks: [
      ...(app.event_hooks ?? []).filter((hook) => hook.webhook_url !== url),
      { hook_type: "webhook", enabled: true, webhook_url: url, event_types: ["message.new"] },
    ],
  });
  await callStream("PUT", `/chat/channeltypes/${CHAT_TYPE}`, {
    automod: "disabled",
    automod_behavior: "flag",
    max_message_length: CHAT_LIMITS.text,
    message_delete_window: CHAT_LIMITS.deleteMinutes * 60,
    typing_events: true,
    read_events: true,
    connect_events: true,
    delivery_events: true,
    custom_events: false,
    reactions: true,
    quotes: true,
    search: true,
    uploads: true,
    replies: true,
    polls: true,
    mutes: false,
    url_enrichment: false,
    push_notifications: false,
    commands: [],
    grants: wanted,
  });
  // Believe what Stream says it did, not what it was asked.
  const { grants } = await callStream<ChannelType>("GET", `/chat/channeltypes/${CHAT_TYPE}`);
  for (const [role, allowed] of Object.entries(wanted)) {
    const extra = (grants?.[role] ?? []).filter((grant) => !allowed.includes(grant));
    if (grants === undefined || extra.length > 0) {
      throw new Error(`Stream still lets ${role} do more than it should: ${extra.join(", ")}`);
    }
  }
  // Stream's other kinds of chat let anyone make one. Cadence uses none of them.
  const { channel_types: types } = await callStream<{
    channel_types: Record<string, ChannelType>;
  }>("GET", "/chat/channeltypes");
  for (const [name, type] of Object.entries(types)) {
    if (name === CHAT_TYPE) continue;
    await callStream("PUT", `/chat/channeltypes/${name}`, {
      automod: type.automod ?? "disabled",
      automod_behavior: type.automod_behavior ?? "flag",
      max_message_length: type.max_message_length ?? CHAT_LIMITS.text,
      grants: { anonymous: [], guest: [], user: [], channel_member: [] },
    });
  }
  await addPeople([STREAM_OWNER]);
}

const batches = <T>(all: readonly T[], size = 100): T[][] =>
  Array.from({ length: Math.ceil(all.length / size) }, (_, i) =>
    all.slice(i * size, (i + 1) * size)
  );

/** People as Stream knows them: an id, and nothing about them. */
async function addPeople(ids: readonly string[]): Promise<void> {
  for (const batch of batches(ids)) {
    await callStream("POST", "/users", {
      users: Object.fromEntries(batch.map((id) => [id, { id, role: "user" }])),
    });
  }
}

const pathOf = (chatId: string) => `/chat/channels/${CHAT_TYPE}/${chatId}`;

/** Everyone Stream has in a chat, which is made if it isn't there yet. */
async function peopleOnStream(chatId: string): Promise<string[]> {
  const ids: string[] = [];
  for (;;) {
    const { members } = await callStream<{ members: { user_id?: string }[] }>(
      "POST",
      `${pathOf(chatId)}/query`,
      {
        state: true,
        data: { created_by_id: STREAM_OWNER },
        members: { limit: 100, offset: ids.length },
        messages: { limit: 1 },
      }
    );
    ids.push(...members.flatMap(({ user_id: id }) => (id === undefined ? [] : [id])));
    if (members.length < 100) return ids;
  }
}

/**
 * Makes who is in a chat on Stream the same as here, and looks again until there's nothing left to
 * change: two of these can run at once, and the one with the older list must not have the last word.
 * False once the chat is gone, there as well as here.
 */
async function makeSame(ctx: ActionCtx, chatId: Id<"chats">): Promise<boolean> {
  for (let look = 0; look < 6; look++) {
    const wanted: { id: Id<"users">; since: number }[] | null = await ctx.runQuery(
      internal.chats.peopleFor,
      { chatId }
    );
    if (wanted === null) {
      await callStream("POST", "/chat/channels/delete", {
        cids: [`${CHAT_TYPE}:${chatId}`],
        hard_delete: true,
      });
      return false;
    }
    const there = new Set(await peopleOnStream(chatId));
    const missing = wanted.filter(({ id }) => !there.has(id));
    const right = new Set<string>(wanted.map(({ id }) => id));
    const extra = [...there].filter((id) => !right.has(id));
    if (missing.length === 0 && extra.length === 0) {
      await ctx.runMutation(internal.chats.saveOnStream, { chatId });
      return true;
    }
    for (const batch of batches(extra)) {
      await callStream("POST", pathOf(chatId), { remove_members: batch });
    }
    await addPeople(missing.map(({ id }) => id));
    // Those added at the same moment see the same part of it: from then on.
    for (const since of new Set(missing.map((one) => one.since))) {
      for (const batch of batches(missing.filter((one) => one.since === since))) {
        await callStream("POST", pathOf(chatId), {
          add_members: batch.map(({ id }) => ({ user_id: id })),
          ...(since === 0 ? {} : { hide_history_before: new Date(since).toISOString() }),
        });
      }
    }
  }
  throw new Error("Who is in this chat keeps changing.");
}

/** Tries again this many times, each twice as long after the last: about eleven hours in all. */
const TRIES = 12;

/** Queued by every change to a chat (`queueSync`, lib/chats.ts). */
export const sync = internalAction({
  args: {
    chatId: v.id("chats"),
    event: v.optional(queuedEventValidator),
    attempt: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, { chatId, event, attempt = 0 }) => {
    if (!streamIsOn()) return null;
    try {
      const isThere = await makeSame(ctx, chatId);
      if (isThere && event !== undefined) await writeEvent(chatId, event);
    } catch (error) {
      console.error(`Couldn't bring a chat up to date (try ${attempt + 1})`, error);
      if (attempt + 1 < TRIES) {
        await ctx.scheduler.runAfter(10_000 * 2 ** attempt, internal.stream.sync, {
          chatId,
          event,
          attempt: attempt + 1,
        });
      }
    }
    return null;
  },
});

async function writeEvent(chatId: string, { id, by, event }: QueuedEvent): Promise<void> {
  try {
    await callStream("POST", `${pathOf(chatId)}/message`, {
      // The app writes the line itself, with everyone's name as it is now.
      message: { id, type: "system", user_id: by, text: event.did, custom: { event } },
    });
  } catch (error) {
    // Written already, by a try whose answer never came back.
    if (error instanceof StreamError && error.message.includes("already exists")) return;
    throw error;
  }
}

/** A closed team is being erased (convex/teamErase.ts): its people go from Stream too. */
export const forgetPeople = internalAction({
  args: { ids: v.array(v.id("users")), attempt: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { ids, attempt = 0 }) => {
    if (!streamIsOn() || ids.length === 0) return null;
    try {
      // Stream refuses the whole list if one of them never opened a chat.
      await addPeople(ids);
      await callStream("POST", "/users/delete", {
        user_ids: ids,
        user: "hard",
        messages: "hard",
        conversations: "hard",
      });
    } catch (error) {
      console.error(`Couldn't delete people from Stream (try ${attempt + 1})`, error);
      if (attempt + 1 < TRIES) {
        await ctx.scheduler.runAfter(10_000 * 2 ** attempt, internal.stream.forgetPeople, {
          ids,
          attempt: attempt + 1,
        });
      }
    }
    return null;
  },
});
