import { createHmac } from "node:crypto";
import { gzipSync } from "node:zlib";

import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { createTestConvex, expectAppError, insertUser } from "../test.setup";
import { fakeStream, STREAM_SECRET } from "./fake.stream";

let stream: ReturnType<typeof fakeStream>;
beforeEach(() => {
  vi.useFakeTimers();
  stream = fakeStream();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const later = () => vi.setSystemTime(Date.now() + 60_000);
const page = { paginationOpts: { numItems: 50, cursor: null } };

/** A head, another admin and two members, all with a phone. */
async function people() {
  const t = createTestConvex();
  const teamId = await t.run((ctx) => ctx.db.insert("teams", { name: "Acme", status: "active" }));
  const join = async (name: string, role: "admin" | "member") => {
    const person = await insertUser(t, { email: `${name.toLowerCase()}@cadence.test`, role });
    await t.run((ctx) => ctx.db.patch("users", person.userId, { teamId, name }));
    await person.asUser.mutation(api.push.savePushToken, { token: `ExponentPushToken[${name}]` });
    return person;
  };
  const head = await join("Ama", "admin");
  const admin = await join("Kofi", "admin");
  const member = await join("Esi", "member");
  const other = await join("Yaw", "member");
  await t.run((ctx) => ctx.db.patch("teams", teamId, { headId: head.userId }));
  later();
  return { t, teamId, head, admin, member, other };
}
type Person = Awaited<ReturnType<typeof people>>["head"];
type Test = Awaited<ReturnType<typeof people>>["t"];

const chats = (who: Person) => who.asUser.query(api.chats.list, {});
const chat = async (who: Person, id: string) => (await chats(who)).find((c) => c.id === id);
const settle = (t: Test) => t.finishAllScheduledFunctions(vi.runAllTimers);
const connect = (who: Person) => who.asUser.action(api.stream.connect, {});
const pushes = async (t: Test) => {
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  return jobs.flatMap(
    (job) =>
      (job.args[0] as { messages?: { to: string; title: string; body: string; url: string }[] })
        .messages ?? []
  );
};
const photo = (t: Test) =>
  t.run((ctx) => ctx.storage.store(new Blob(["x"], { type: "image/jpeg" })));
const make = (who: Person, others: Person[], name = "Design") =>
  who.asUser.mutation(api.chats.make, { name, people: others.map((one) => one.userId) });
const on = (chatId: string) => stream.channels.get(chatId);
const inIt = (chatId: string) => [...(on(chatId)?.members.keys() ?? [])].sort();
const ids = (...who: Person[]) => who.map((one) => one.userId as string).sort();
const teamChatId = async (who: Person) => (await chat(who, "team"))!.streamId!;

/** Stream telling us of a message, signed as it signs. */
async function hear(
  t: Test,
  chatId: string,
  userId: string,
  message: object,
  { secret = STREAM_SECRET, zip = false } = {}
) {
  const body = Buffer.from(
    JSON.stringify({
      type: "message.new",
      channel_type: "messaging",
      channel_id: chatId,
      message: { id: "m1", type: "regular", user: { id: userId }, ...message },
    })
  );
  const response = await t.fetch("/stream", {
    method: "POST",
    headers: { "X-Signature": createHmac("sha256", secret).update(body).digest("hex") },
    body: new Uint8Array(zip ? gzipSync(body) : body),
  });
  return response.status;
}

test("without Stream's settings there's nothing to connect to, and nothing breaks", async () => {
  vi.stubEnv("STREAM_API_KEY", "");
  const { t, admin, member } = await people();
  expect(await connect(member)).toBeNull();
  await make(admin, [member]);
  await settle(t);
  expect(stream.calls).toEqual([]);
  expect((await t.fetch("/stream", { method: "POST", body: "{}" })).status).toBe(404);
});

test("connecting: a key for the caller alone, for an hour, and nothing about them on Stream", async () => {
  const { t, head, admin, member, other } = await people();
  const got = await connect(member);
  expect(got).toMatchObject({ key: "test-key", userId: member.userId });
  const claims = JSON.parse(Buffer.from(got!.token.split(".")[1], "base64url").toString());
  expect(claims.user_id).toBe(member.userId);
  expect(claims.exp - claims.iat).toBeLessThanOrEqual(3605);
  expect(claims.server).toBeUndefined();

  const chatId = await teamChatId(member);
  expect(inIt(chatId)).toEqual(ids(head, admin, member, other));
  await head.asUser.mutation(api.chats.rename, { chatId: "team", name: "Secret name" });
  await settle(t);
  const told = JSON.stringify(stream.calls);
  for (const private_ of ["Esi", "esi@", "Acme", "Secret name"])
    expect(told).not.toContain(private_);

  await expect(t.action(api.stream.connect, {})).rejects.toThrow();
  await t.run((ctx) => ctx.db.patch("users", member.userId, { isActive: false }));
  await expectAppError(connect(member), "ACCOUNT_INACTIVE");
});

test("Stream is locked down before anyone gets in, and nobody does if that didn't work", async () => {
  const { member } = await people();
  stream.app.event_hooks = [{ hook_type: "webhook", webhook_url: "https://else.test" }];
  stream.ignoresGrants = true;
  await expectAppError(connect(member), "UNAVAILABLE");
  stream.ignoresGrants = false;
  await connect(member);
  expect(stream.app.grants).toEqual({ anonymous: [], guest: [], user: ["create-poll-any-team"] });
  for (const type of ["messaging", "livestream", "team"]) {
    expect(stream.types[type].grants!.user).toEqual([]);
  }
  expect(stream.types.livestream.grants!.channel_member).toEqual([]);
  const allowed = stream.types.messaging.grants!.channel_member;
  expect(allowed).toContain("create-message");
  for (const never of [
    "create-channel",
    "update-channel-members",
    "search-user",
    "update-channel",
  ]) {
    expect(allowed).not.toContain(never);
  }
  expect(stream.app.event_hooks).toHaveLength(2);
  const before = stream.calls.length;
  await connect(member);
  expect(stream.calls.slice(before).some((call) => call.path === "/app")).toBe(false); // once is enough
});

test("only the head changes the team's chat; the team's own name stays", async () => {
  const { t, teamId, head, admin } = await people();
  await expectAppError(
    admin.asUser.mutation(api.chats.rename, { chatId: "team", name: "Mine" }),
    "FORBIDDEN"
  );
  await head.asUser.mutation(api.chats.rename, { chatId: "team", name: " The  crew " });
  await head.asUser.mutation(api.chats.setPicture, { chatId: "team", storageId: await photo(t) });
  expect(await chat(admin, "team")).toMatchObject({ name: "The crew", canEdit: false });
  expect((await chat(admin, "team"))?.picture).toContain("http");
  expect((await t.run((ctx) => ctx.db.get("teams", teamId)))?.name).toBe("Acme");
  await expectAppError(
    head.asUser.mutation(api.chats.addPeople, { chatId: "team", people: [admin.userId] }),
    "INVALID_ARGUMENT"
  );
  await expectAppError(
    head.asUser.mutation(api.chats.rename, { chatId: "team", name: " " }),
    "INVALID_ARGUMENT"
  );
  await expectAppError(
    head.asUser.mutation(api.chats.leave, { chatId: "team" }),
    "INVALID_ARGUMENT"
  );
  // One chat, however many people used it first.
  expect(await t.run((ctx) => ctx.db.query("chats").collect())).toHaveLength(1);
});

test("Cadence's welcome comes once to each person, in the team's chat alone", async () => {
  const { t, admin, member } = await people();
  const chatId = await make(admin, [member]);
  await settle(t);
  const welcomeOf = async (who: Person, id: string) => (await chat(who, id))?.welcome;
  expect(await welcomeOf(member, "team")).toEqual({ team: "Acme", at: null });
  expect(await welcomeOf(member, chatId)).toBeNull();
  await member.asUser.mutation(api.chats.welcome, {});
  const { at } = (await welcomeOf(member, "team"))!;
  expect(at).toBeTypeOf("number");
  // Opened again: it stays where it came. Nobody else has had theirs.
  vi.advanceTimersByTime(60_000);
  await member.asUser.mutation(api.chats.welcome, {});
  expect(await welcomeOf(member, "team")).toEqual({ team: "Acme", at });
  expect(await welcomeOf(admin, "team")).toEqual({ team: "Acme", at: null });
  await expect(t.mutation(api.chats.welcome, {})).rejects.toThrow();
});

test("a group: made by whoever manages people, and nobody outside it is in it, the head included", async () => {
  const { t, head, admin, member, other } = await people();
  await expectAppError(make(member, [other]), "FORBIDDEN");
  await expectAppError(make(admin, [member], ""), "INVALID_ARGUMENT");
  await expectAppError(make(admin, []), "INVALID_ARGUMENT");
  await expectAppError(make(admin, [admin]), "INVALID_ARGUMENT");
  const chatId = await make(admin, [member, member]);
  await settle(t);
  expect(await chat(member, chatId)).toMatchObject({ name: "Design", canEdit: false });
  expect((await chat(admin, chatId))?.people).toEqual([admin.userId, member.userId]);
  expect(inIt(chatId)).toEqual(ids(admin, member));
  expect(on(chatId)!.messages).toMatchObject([
    { type: "system", user_id: admin.userId, custom: { event: { did: "made" } } },
  ]);

  for (const outsider of [head, other]) {
    expect(await chat(outsider, chatId)).toBeUndefined();
    for (const attempt of [
      outsider.asUser.mutation(api.chats.setMuted, { chatId, isMuted: true }),
      outsider.asUser.mutation(api.chats.rename, { chatId, name: "x" }),
      outsider.asUser.mutation(api.chats.setPicture, { chatId, storageId: null }),
      outsider.asUser.mutation(api.chats.addPeople, { chatId, people: [outsider.userId] }),
      outsider.asUser.mutation(api.chats.leave, { chatId }),
    ]) {
      await expectAppError(attempt, "NOT_FOUND");
    }
    await connect(outsider);
    expect(inIt(chatId)).toEqual(ids(admin, member));
    const feed = JSON.stringify(await outsider.asUser.query(api.activity.feed, page));
    expect(feed).not.toContain("Design");
  }
  expect(JSON.stringify(await member.asUser.query(api.activity.feed, page))).toContain("Design");
});

test("someone added reads from then on, and hears of it; taken out, nothing more", async () => {
  const { t, admin, member, other } = await people();
  const chatId = await make(admin, [member]);
  await settle(t);
  later();
  const add = (who: Person, others: Person[]) =>
    who.asUser.mutation(api.chats.addPeople, { chatId, people: others.map((one) => one.userId) });
  await expectAppError(add(member, [other]), "FORBIDDEN");
  const at = Date.now();
  await add(admin, [other, member]);
  await settle(t);
  expect(inIt(chatId)).toEqual(ids(admin, member, other));
  expect(on(chatId)!.members.get(other.userId)).toBe(at);
  expect((await chat(other, chatId))?.since).toBe(at);
  expect(on(chatId)!.messages.at(-1)!.custom.event).toEqual({
    did: "added",
    people: [other.userId],
  });
  expect(await pushes(t)).toContainEqual(
    expect.objectContaining({ to: "ExponentPushToken[Yaw]", url: `/chats/${chatId}` })
  );
  await expectAppError(add(admin, [other]), "INVALID_ARGUMENT");

  const out = (who: Person, userId: Id<"users">) =>
    who.asUser.mutation(api.chats.removePerson, { chatId, userId });
  await expectAppError(out(member, other.userId), "FORBIDDEN");
  await expectAppError(out(admin, admin.userId), "INVALID_ARGUMENT");
  await out(admin, other.userId);
  await expectAppError(out(admin, other.userId), "NOT_FOUND");
  await settle(t);
  expect(await chat(other, chatId)).toBeUndefined();
  expect(inIt(chatId)).toEqual(ids(admin, member));

  // Added back: only from then on.
  later();
  const back = Date.now();
  await add(admin, [other]);
  await settle(t);
  expect(on(chatId)!.members.get(other.userId)).toBe(back);
});

test("a change that runs late never puts back someone who was taken out", async () => {
  const { t, admin, member, other } = await people();
  const chatId = await make(admin, [member, other]);
  await settle(t);
  await admin.asUser.mutation(api.chats.removePerson, { chatId, userId: other.userId });
  await settle(t);
  // Taken out here while the job was reading Stream's list: the next look sees it.
  await admin.asUser.mutation(api.chats.addPeople, { chatId, people: [other.userId] });
  let removed = false;
  stream.onAdd = async () => {
    if (removed) return;
    removed = true;
    await admin.asUser.mutation(api.chats.removePerson, { chatId, userId: other.userId });
  };
  await settle(t);
  expect(removed).toBe(true);
  expect(inIt(chatId)).toEqual(ids(admin, member));
});

test("when Stream can't be reached the change is made later, and its line written once", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { t, admin, member } = await people();
  stream.failures = 3;
  const chatId = await make(admin, [member]);
  await settle(t);
  expect(inIt(chatId)).toEqual(ids(admin, member));
  expect(on(chatId)!.messages).toHaveLength(1);
});

test("a group has one admin, who made it; when they go, someone else is", async () => {
  const { t, head, admin, member, other } = await people();
  const chatId = await make(admin, [head, member, other]);
  // Not even the team's head runs someone else's group.
  await expectAppError(
    head.asUser.mutation(api.chats.removePerson, { chatId, userId: other.userId }),
    "FORBIDDEN"
  );
  await expectAppError(head.asUser.mutation(api.chats.rename, { chatId, name: "x" }), "FORBIDDEN");
  expect(await chat(member, chatId)).toMatchObject({ adminId: admin.userId, canEdit: false });

  // While they're deleting their account someone else stands in; back, it's theirs again.
  const leaving = (to: object) => t.run((ctx) => ctx.db.patch("users", admin.userId, to));
  await leaving({ isActive: false, deletesAt: Date.now() + 1e6 });
  expect((await chat(member, chatId))?.adminId).toBe(head.userId);
  await leaving({ isActive: true, deletesAt: undefined });
  expect((await chat(member, chatId))?.adminId).toBe(admin.userId);

  await admin.asUser.mutation(api.chats.leave, { chatId });
  await settle(t);
  expect(await chat(admin, chatId)).toBeUndefined();
  expect(on(chatId)!.messages.at(-1)).toMatchObject({
    user_id: admin.userId,
    custom: { event: { did: "left" } },
  });
  expect(await chat(head, chatId)).toMatchObject({ adminId: head.userId, canEdit: true });
  // Added back, they're in it like anyone else.
  await head.asUser.mutation(api.chats.addPeople, { chatId, people: [admin.userId] });
  expect(await chat(admin, chatId)).toMatchObject({ adminId: head.userId, canEdit: false });

  // Nobody left who makes groups: whoever has been in it longest.
  await head.asUser.mutation(api.chats.leave, { chatId });
  await head.asUser.mutation(api.users.setActive, { userId: admin.userId, isActive: false });
  expect(await chat(member, chatId)).toMatchObject({ adminId: member.userId, canEdit: true });
  await member.asUser.mutation(api.chats.leave, { chatId });
  await settle(t);
  expect(inIt(chatId)).toEqual(ids(other));
});

test("a one-to-one chat is the same from both sides, and only theirs", async () => {
  const { t, head, admin, member, other } = await people();
  const chatId = await member.asUser.mutation(api.chats.direct, { userId: other.userId });
  expect(await other.asUser.mutation(api.chats.direct, { userId: member.userId })).toBe(chatId);
  await settle(t);
  expect(inIt(chatId)).toEqual(ids(member, other));
  expect(await chat(member, chatId)).toMatchObject({
    name: "Yaw",
    withId: other.userId,
    adminId: null,
    canEdit: false,
    since: 0,
  });
  expect(await chat(other, chatId)).toMatchObject({ name: "Esi", withId: member.userId });
  expect(await chat(head, chatId)).toBeUndefined();
  for (const who of [member, other]) {
    for (const attempt of [
      who.asUser.mutation(api.chats.rename, { chatId, name: "x" }),
      who.asUser.mutation(api.chats.addPeople, { chatId, people: [admin.userId] }),
      who.asUser.mutation(api.chats.removePerson, { chatId, userId: member.userId }),
      who.asUser.mutation(api.chats.leave, { chatId }),
    ]) {
      await expectAppError(attempt, "INVALID_ARGUMENT");
    }
  }
  await expectAppError(
    member.asUser.mutation(api.chats.direct, { userId: member.userId }),
    "INVALID_ARGUMENT"
  );
  const feed = JSON.stringify(await head.asUser.query(api.activity.feed, page));
  expect(feed).not.toContain(chatId);

  // Gone and back: it waits for them, and nobody else can start one meanwhile.
  await admin.asUser.mutation(api.users.setActive, { userId: other.userId, isActive: false });
  await settle(t);
  expect(inIt(chatId)).toEqual(ids(member));
  expect(await chat(member, chatId)).toMatchObject({ name: "Yaw" });
  await expectAppError(
    admin.asUser.mutation(api.chats.direct, { userId: other.userId }),
    "INVALID_ARGUMENT"
  );
  await admin.asUser.mutation(api.users.setActive, { userId: other.userId, isActive: true });
  await settle(t);
  expect(inIt(chatId)).toEqual(ids(member, other));
});

test("someone deactivated is out of every chat; back, only in the team's", async () => {
  const { t, admin, member, other } = await people();
  await connect(other);
  const team = await teamChatId(admin);
  const chatId = await make(admin, [member, other]);
  await settle(t);
  await admin.asUser.mutation(api.users.setActive, { userId: other.userId, isActive: false });
  await settle(t);
  await expectAppError(chats(other), "ACCOUNT_INACTIVE");
  expect(inIt(team)).not.toContain(other.userId);
  expect(inIt(chatId)).toEqual(ids(admin, member));

  await admin.asUser.mutation(api.users.setActive, { userId: other.userId, isActive: true });
  await settle(t);
  expect((await chats(other)).map((one) => one.id)).toEqual(["team"]);
  expect(inIt(team)).toContain(other.userId);
  expect(inIt(chatId)).toEqual(ids(admin, member));
});

test("a new message tells the others, but not whoever muted it, and only if Stream says so", async () => {
  const { t, head, member, other } = await people();
  await connect(member);
  const team = await teamChatId(member);
  await other.asUser.mutation(api.chats.setMuted, { chatId: "team", isMuted: true });
  expect(await hear(t, team, member.userId, { text: " Morning " })).toBe(200);
  const sent = (await pushes(t)).filter((push) => push.body === "New message");
  expect(sent.map((push) => push.to).sort()).toEqual([
    "ExponentPushToken[Ama]",
    "ExponentPushToken[Kofi]",
  ]);
  expect(sent[0]).toMatchObject({ title: "Acme", url: "/chats/team" });

  // Neither what was written nor who wrote it is in anything a phone is sent.
  expect(JSON.stringify(await pushes(t))).not.toMatch(/Morning|Esi/);

  // Zipped, and a photo without words.
  const image = { text: "", attachments: [{ type: "image" }] };
  expect(await hear(t, team, member.userId, image, { zip: true })).toBe(200);
  expect((await pushes(t)).filter((push) => push.body === "New message")).toHaveLength(4);

  // Between two people, it's from the other one.
  const chatId = await member.asUser.mutation(api.chats.direct, { userId: head.userId });
  await hear(t, chatId, member.userId, { text: "Just us" });
  const just = (await pushes(t)).filter((push) => push.url === `/chats/${chatId}`);
  expect(JSON.stringify(await pushes(t))).not.toContain("Just us");
  expect(just).toEqual([
    expect.objectContaining({ to: "ExponentPushToken[Ama]", title: "Esi", body: "New message" }),
  ]);

  // Not signed, about a chat they aren't in, or a line of ours: nobody hears.
  const count = (await pushes(t)).length;
  expect(await hear(t, team, member.userId, { text: "x" }, { secret: "wrong" })).toBe(401);
  expect((await t.fetch("/stream", { method: "POST", body: "{}" })).status).toBe(401);
  expect(await hear(t, chatId, other.userId, { text: "x" })).toBe(200);
  expect(await hear(t, "nothing", member.userId, { text: "x" })).toBe(200);
  expect(await hear(t, team, member.userId, { type: "system", text: "x" })).toBe(200);
  expect((await pushes(t)).length).toBe(count);
});

test("a task shown in a chat says how it is now, to its own team", async () => {
  const { t, teamId, head, member } = await people();
  const taskId = await t.run(async (ctx) => {
    const featureId = await ctx.db.insert("features", {
      teamId,
      title: "Site",
      description: "",
      expectedResult: "",
      sourceNote: "",
      status: "planned",
      deadline: Date.now() + 1e9,
      createdBy: head.userId,
    });
    return await ctx.db.insert("tasks", {
      teamId,
      featureId,
      title: "Write the page",
      description: "",
      kind: "content",
      acceptanceCriteria: [],
      priority: "medium",
      ownerId: member.userId,
      status: "todo",
      progress: 0,
      countsAsLate: false,
    });
  });
  await t.run((ctx) => ctx.db.patch("tasks", taskId, { status: "in_progress" }));
  expect(await head.asUser.query(api.chats.task, { taskId })).toMatchObject({
    title: "Write the page",
    status: "in_progress",
    ownerId: member.userId,
  });
  expect(await head.asUser.query(api.chats.task, { taskId: "nope" })).toBeNull();
});

test("deleting an account takes someone out of their chats", async () => {
  const { t, admin, member, other } = await people();
  const chatId = await make(admin, [member]);
  const direct = await member.asUser.mutation(api.chats.direct, { userId: other.userId });
  await settle(t);
  await t.run((ctx) =>
    ctx.db.patch("users", member.userId, { isActive: false, deletesAt: Date.now() - 1 })
  );
  await t.mutation(internal.accountDelete.eraseDue, {});
  await settle(t);
  expect((await chat(admin, chatId))?.people).toEqual([admin.userId]);
  expect(inIt(chatId)).toEqual(ids(admin));
  expect(inIt(direct)).toEqual(ids(other));
  expect((await chat(other, direct))?.name).toBe("Former teammate");
});
