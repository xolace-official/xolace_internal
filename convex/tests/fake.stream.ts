import { vi } from "vitest";

/**
 * A pretend Stream for tests: it keeps apps, kinds of chat, who is in each one and our own lines, as
 * the real one does for what convex/stream.ts asks of it. (Two dots in the name: never deployed.)
 */
export const STREAM_SECRET = "test-secret";

type Channel = {
  /** Each member, and from when they may read (0: all of it). */
  members: Map<string, number>;
  messages: { id: string; type: string; user_id: string; custom: { event?: unknown } }[];
};
type Kind = { name: string; grants?: Record<string, string[]> };
type Body = Record<string, unknown>;

export function fakeStream() {
  vi.stubEnv("STREAM_API_KEY", "test-key");
  vi.stubEnv("STREAM_API_SECRET", STREAM_SECRET);
  vi.stubEnv("CONVEX_SITE_URL", "https://cadence-test.convex.site");
  const open = { channel_member: ["create-channel"], user: ["create-channel", "search-user"] };
  const kind = (name: string): Kind => ({ name, grants: open });
  const state = {
    calls: [] as { method: string; path: string; body: unknown }[],
    app: { event_hooks: [] as object[], grants: {} as object },
    types: {
      messaging: kind("messaging"),
      livestream: kind("livestream"),
      team: kind("team"),
    } as Record<string, Kind>,
    users: new Set<string>(),
    deletedUsers: [] as string[],
    channels: new Map<string, Channel>(),
    /** What the head's copy reads, by chat. */
    history: new Map<string, object[]>(),
    ignoresGrants: false,
    /** The next this many calls fail. */
    failures: 0,
    onAdd: async () => {},
  };

  const answer = async (method: string, path: string, body: Body): Promise<object | null> => {
    if (path === "/app") {
      if (method === "PATCH") Object.assign(state.app, body);
      return { app: state.app };
    }
    if (path === "/permissions") {
      const known = [
        "create-message",
        "read-channel",
        "read-channel-members",
        "create-poll-any-team",
        "ban-user",
      ];
      return { permissions: known.map((id) => ({ id })) };
    }
    if (path === "/users") {
      for (const id of Object.keys(body.users as object)) state.users.add(id);
      return {};
    }
    if (path === "/users/delete") {
      const ids = body.user_ids as string[];
      if (ids.some((id) => !state.users.has(id))) return null;
      state.deletedUsers.push(...ids);
      return {};
    }
    if (path === "/chat/channeltypes") return { channel_types: state.types };
    const type = /^\/chat\/channeltypes\/(\w+)$/.exec(path)?.[1];
    if (type !== undefined) {
      if (method === "PUT" && !state.ignoresGrants) Object.assign(state.types[type], body);
      return state.types[type];
    }
    if (path === "/chat/channels/delete") {
      for (const cid of body.cids as string[]) state.channels.delete(cid.split(":")[1]);
      return {};
    }
    const [, id, rest] = /^\/chat\/channels\/messaging\/(\w+)(\/\w+)?$/.exec(path) ?? [];
    if (id === undefined) return null;
    if (method === "GET") return { messages: state.history.get(id) ?? [] };
    if (rest === "/query" && !state.channels.has(id)) {
      state.channels.set(id, { members: new Map(), messages: [] });
    }
    const channel = state.channels.get(id);
    if (channel === undefined) return null;
    if (rest === "/query") {
      const { limit, offset } = body.members as { limit: number; offset: number };
      const all = [...channel.members.keys()].map((user_id) => ({ user_id }));
      return { members: all.slice(offset, offset + limit) };
    }
    if (rest === "/message") {
      const message = body.message as Channel["messages"][number];
      if (channel.messages.some((one) => one.id === message.id)) return null;
      channel.messages.push(message);
      return {};
    }
    for (const out of (body.remove_members as string[] | undefined) ?? []) {
      channel.members.delete(out);
    }
    const added = (body.add_members as { user_id: string }[] | undefined) ?? [];
    if (added.some((one) => !state.users.has(one.user_id))) return null;
    const from = body.hide_history_before as string | undefined;
    for (const { user_id } of added) {
      channel.members.set(user_id, from === undefined ? 0 : Date.parse(from));
    }
    if (added.length > 0) await state.onAdd();
    return {};
  };

  const before = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    const at = new URL(String(url));
    if (at.host !== "chat.stream-io-api.com") return await before(url, init);
    const path = at.pathname.replace("/api/v2", "");
    const body = JSON.parse(String(init?.body ?? "{}")) as Body;
    const method = init?.method ?? "GET";
    state.calls.push({ method, path, body });
    if (state.failures > 0) {
      state.failures -= 1;
      return new Response("busy", { status: 503 });
    }
    const result = await answer(method, path, body);
    return result === null
      ? new Response(JSON.stringify({ message: "already exists" }), { status: 400 })
      : Response.json(result);
  });
  return state;
}
