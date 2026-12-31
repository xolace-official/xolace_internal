import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { createTestConvex, expectAppError, insertUser } from "../test.setup";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => vi.useRealTimers());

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
const read = async (who: Person, chatId: string) =>
  (await who.asUser.query(api.chats.messages, { chatId, ...page })).page;
const texts = async (who: Person, chatId: string) => (await read(who, chatId)).map((m) => m.text);
const say = async (who: Person, chatId: string, text: string) => {
  later();
  await who.asUser.mutation(api.chats.send, { chatId, text });
  later();
};
const pushes = async (t: Test) => {
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  return jobs.flatMap(
    (job) =>
      (job.args[0] as { messages?: { to: string; title: string; body: string; url: string }[] })
        .messages ?? []
  );
};
const photo = (t: Test, type = "image/jpeg") =>
  t.run((ctx) => ctx.storage.store(new Blob(["x"], { type })));

test("the team's chat: everyone is in it, what's written stays, and it says what is new", async () => {
  const { t, head, member, other } = await people();
  expect(await chats(member)).toMatchObject([
    { id: "team", name: "Acme", people: null, unread: 0, last: null, canEdit: false },
  ]);
  expect(await read(member, "team")).toEqual([]);

  await say(member, "team", " Morning ");
  await say(head, "team", "Hello");
  expect(await texts(other, "team")).toEqual(["Hello", "Morning"]);
  expect((await chat(other, "team"))?.unread).toBe(2);
  expect((await chat(member, "team"))?.unread).toBe(1);
  expect((await chat(head, "team"))?.unread).toBe(0); // writing in it is reading it

  await other.asUser.mutation(api.chats.markSeen, { chatId: "team" });
  expect((await chat(other, "team"))?.unread).toBe(0);
  // One chat, however many people used it first.
  expect(await t.run((ctx) => ctx.db.query("chats").collect())).toHaveLength(1);

  const sent = (await pushes(t)).filter((push) => push.body === "Ama: Hello");
  expect(sent.map((push) => push.to).sort()).toEqual([
    "ExponentPushToken[Esi]",
    "ExponentPushToken[Kofi]",
    "ExponentPushToken[Yaw]",
  ]);
  expect(sent[0]).toMatchObject({ title: "Acme", url: "/chats/team" });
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
});

test("a group: made by whoever manages people, and read by nobody outside it, the head included", async () => {
  const { t, head, admin, member, other } = await people();
  await expectAppError(
    member.asUser.mutation(api.chats.make, { name: "Us", people: [other.userId] }),
    "FORBIDDEN"
  );
  for (const [name, who] of [
    ["", [member.userId]],
    ["Design", []],
    ["Design", [admin.userId]],
  ] as [string, Id<"users">[]][]) {
    await expectAppError(
      admin.asUser.mutation(api.chats.make, { name, people: who }),
      "INVALID_ARGUMENT"
    );
  }
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [member.userId, member.userId],
  });
  expect(await chat(member, chatId)).toMatchObject({ name: "Design", unread: 1, canEdit: false });
  expect((await chat(admin, chatId))?.people).toEqual([admin.userId, member.userId]);
  expect(await chat(admin, chatId)).toMatchObject({ unread: 0, canEdit: true });
  await say(member, chatId, "Secret plan");

  for (const outsider of [head, other]) {
    expect(await chat(outsider, chatId)).toBeUndefined();
    expect(await read(outsider, chatId)).toEqual([]);
    const [{ id: messageId }] = await read(member, chatId);
    for (const attempt of [
      outsider.asUser.mutation(api.chats.send, { chatId, text: "x" }),
      outsider.asUser.mutation(api.chats.react, { messageId, as: "like" }),
      outsider.asUser.mutation(api.chats.markSeen, { chatId }),
      outsider.asUser.mutation(api.chats.setMuted, { chatId, isMuted: true }),
      outsider.asUser.mutation(api.chats.rename, { chatId, name: "x" }),
      outsider.asUser.mutation(api.chats.setPicture, { chatId, storageId: null }),
      outsider.asUser.mutation(api.chats.addPeople, { chatId, people: [outsider.userId] }),
    ]) {
      await expectAppError(attempt, "NOT_FOUND");
    }
    const feed = JSON.stringify(await outsider.asUser.query(api.activity.feed, page));
    expect(feed).not.toContain("Design");
  }
  const own = JSON.stringify(await member.asUser.query(api.activity.feed, page));
  expect(own).toContain("Design");
  expect(own).not.toContain("Secret plan"); // what's written is never in the log
  expect((await pushes(t)).filter((push) => push.body.includes("Secret")).map((p) => p.to)).toEqual(
    ["ExponentPushToken[Kofi]"]
  );
});

test("someone added sees what's written from then on, and hears of it", async () => {
  const { t, admin, member, other } = await people();
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [member.userId],
  });
  await say(member, chatId, "Before");
  const [before] = await read(member, chatId);
  await expectAppError(
    member.asUser.mutation(api.chats.addPeople, { chatId, people: [other.userId] }),
    "FORBIDDEN"
  );
  await admin.asUser.mutation(api.chats.addPeople, {
    chatId,
    people: [other.userId, member.userId],
  });
  later();
  await member.asUser.mutation(api.chats.send, { chatId, text: "Welcome", replyTo: before.id });

  const seen = await read(other, chatId);
  expect(seen.map((m) => m.text)).toEqual(["Welcome", ""]);
  expect(seen[1].event).toEqual({ did: "added", people: [other.userId] });
  expect(seen[0].answers).toBeNull(); // it answers something from before them
  expect((await read(member, chatId))[0].answers).toEqual({ from: member.userId, text: "Before" });
  expect((await chat(other, chatId))?.unread).toBe(2);
  await expectAppError(
    other.asUser.mutation(api.chats.react, { messageId: before.id, as: "like" }),
    "NOT_FOUND"
  );
  expect(await pushes(t)).toContainEqual(
    expect.objectContaining({ to: "ExponentPushToken[Yaw]", url: `/chats/${chatId}` })
  );
  await expectAppError(
    admin.asUser.mutation(api.chats.addPeople, { chatId, people: [other.userId] }),
    "INVALID_ARGUMENT"
  );
});

test("someone taken out can't read any of it again; added back, only from then on", async () => {
  const { t, admin, member, other } = await people();
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [member.userId, other.userId],
  });
  await say(member, chatId, "Before");
  const out = (who: Person, userId: Id<"users">, id: string = chatId) =>
    who.asUser.mutation(api.chats.removePerson, { chatId: id, userId });
  await expectAppError(out(member, other.userId), "FORBIDDEN");
  await expectAppError(out(admin, admin.userId), "INVALID_ARGUMENT");
  await out(admin, other.userId);
  await expectAppError(out(admin, other.userId), "NOT_FOUND");

  expect(await chat(other, chatId)).toBeUndefined();
  expect(await read(other, chatId)).toEqual([]);
  await expectAppError(
    other.asUser.mutation(api.chats.send, { chatId, text: "Still here?" }),
    "NOT_FOUND"
  );
  await say(member, chatId, "Without them");
  const told = (await pushes(t)).filter((push) => push.body.includes("Without them"));
  expect(told.map((push) => push.to)).toEqual(["ExponentPushToken[Kofi]"]);
  expect((await read(member, chatId))[1].event).toEqual({ did: "removed", people: [other.userId] });

  await admin.asUser.mutation(api.chats.addPeople, { chatId, people: [other.userId] });
  await say(member, chatId, "Welcome back");
  expect(await texts(other, chatId)).toEqual(["Welcome back", ""]);
});

test("a group has one admin, who made it; when they go, someone else is", async () => {
  const { t, head, admin, member, other } = await people();
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [head.userId, member.userId, other.userId],
  });
  // Not even the team's head runs someone else's group.
  await expectAppError(
    head.asUser.mutation(api.chats.removePerson, { chatId, userId: other.userId }),
    "FORBIDDEN"
  );
  await expectAppError(head.asUser.mutation(api.chats.rename, { chatId, name: "x" }), "FORBIDDEN");
  expect(await chat(member, chatId)).toMatchObject({ adminId: admin.userId, canEdit: false });

  // While they're deleting their account someone else stands in; back, it's theirs again.
  const leaving = (to: object) => t.run((ctx) => ctx.db.patch("users", admin.userId, to));
  await leaving({ isActive: false, deletesAt: Date.now() + 1000 });
  expect((await chat(member, chatId))?.adminId).toBe(head.userId);
  await leaving({ isActive: true, deletesAt: undefined });
  expect((await chat(member, chatId))?.adminId).toBe(admin.userId);

  await admin.asUser.mutation(api.chats.leave, { chatId });
  expect(await chat(admin, chatId)).toBeUndefined();
  expect((await read(member, chatId))[0]).toMatchObject({
    from: admin.userId,
    event: { did: "left", people: [] },
  });
  expect(await chat(head, chatId)).toMatchObject({ adminId: head.userId, canEdit: true });
  // Added back, they're in it like anyone else.
  await head.asUser.mutation(api.chats.addPeople, { chatId, people: [admin.userId] });
  expect(await chat(admin, chatId)).toMatchObject({ adminId: head.userId, canEdit: false });

  // Nobody left who makes groups: whoever has been in it longest.
  await head.asUser.mutation(api.chats.leave, { chatId });
  await head.asUser.mutation(api.users.setActive, { userId: admin.userId, isActive: false });
  expect(await chat(member, chatId)).toMatchObject({ adminId: member.userId, canEdit: true });
  await member.asUser.mutation(api.chats.removePerson, { chatId, userId: other.userId });
  await member.asUser.mutation(api.chats.leave, { chatId });
  expect(await read(member, chatId)).toEqual([]);
  await expectAppError(
    member.asUser.mutation(api.chats.leave, { chatId: "team" }),
    "INVALID_ARGUMENT"
  );
});

test("a message can be taken back for an hour, by whoever wrote it, and nothing of it is left", async () => {
  const { t, head, member } = await people();
  const photoId = await photo(t);
  await member.asUser.mutation(api.chats.send, { chatId: "team", text: "Oops", photoId });
  const [{ id: messageId }] = await read(head, "team");
  await head.asUser.mutation(api.chats.react, { messageId, as: "like" });
  await head.asUser.mutation(api.chats.send, { chatId: "team", text: "What?", replyTo: messageId });
  await expectAppError(head.asUser.mutation(api.chats.remove, { messageId }), "FORBIDDEN");

  await member.asUser.mutation(api.chats.remove, { messageId });
  const [answer, gone] = await read(head, "team");
  expect(gone).toMatchObject({ text: "", photo: null, reactions: [], isDeleted: true });
  expect(answer.answers?.text).toBe("Deleted message");
  expect(await t.run((ctx) => ctx.storage.get(photoId))).toBeNull();
  for (const attempt of [
    member.asUser.mutation(api.chats.remove, { messageId }),
    head.asUser.mutation(api.chats.react, { messageId, as: "like" }),
    head.asUser.mutation(api.chats.send, { chatId: "team", text: "x", replyTo: messageId }),
  ]) {
    await expectAppError(attempt, "NOT_FOUND");
  }

  await say(member, "team", "Stays");
  const [{ id: old }] = await read(member, "team");
  vi.setSystemTime(Date.now() + 61 * 60_000);
  await expectAppError(
    member.asUser.mutation(api.chats.remove, { messageId: old }),
    "INVALID_ARGUMENT"
  );
});

test("who has read it: only for whoever wrote it, and only people who were there", async () => {
  const { admin, member, other } = await people();
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [member.userId],
  });
  await say(admin, chatId, "Read this");
  const [{ id: messageId }] = await read(admin, chatId);
  const seenBy = (who: Person) => who.asUser.query(api.chats.seenBy, { messageId });
  expect(await seenBy(admin)).toEqual({ seen: [], waiting: [member.userId] });
  await member.asUser.mutation(api.chats.markSeen, { chatId });
  await admin.asUser.mutation(api.chats.addPeople, { chatId, people: [other.userId] });
  expect(await seenBy(admin)).toEqual({ seen: [member.userId], waiting: [] });
  expect(await seenBy(member)).toBeNull();

  await say(admin, "team", "All of you");
  await other.asUser.mutation(api.chats.markSeen, { chatId: "team" });
  const [{ id }] = await read(admin, "team");
  const everyone = await admin.asUser.query(api.chats.seenBy, { messageId: id });
  expect(everyone?.seen).toEqual([other.userId]);
  expect(everyone?.waiting).toHaveLength(2);
});

test("a task shown in a chat says how it is now", async () => {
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
  await member.asUser.mutation(api.chats.send, { chatId: "team", text: "", taskId });
  await t.run((ctx) => ctx.db.patch("tasks", taskId, { status: "in_progress" }));
  expect((await read(head, "team"))[0]).toMatchObject({
    words: "Task: Write the page",
    task: { id: taskId, status: "in_progress", ownerId: member.userId },
  });
  expect((await pushes(t)).map((push) => push.body)).toContain("Esi: Task: Write the page");
});

test("someone deactivated is out of their groups, and still is once they're back", async () => {
  const { t, admin, member, other } = await people();
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [member.userId, other.userId],
  });
  await say(other, "team", "Hello all");
  await admin.asUser.mutation(api.users.setActive, { userId: other.userId, isActive: false });
  await expectAppError(chats(other), "ACCOUNT_INACTIVE");
  await expectAppError(read(other, chatId), "ACCOUNT_INACTIVE");
  await say(member, chatId, "Private");
  expect((await pushes(t)).filter((push) => push.body.includes("Private"))).toHaveLength(1);
  expect((await chat(admin, chatId))?.people).toEqual([admin.userId, member.userId]);

  await admin.asUser.mutation(api.users.setActive, { userId: other.userId, isActive: true });
  expect((await chats(other)).map((one) => one.id)).toEqual(["team"]);
  expect(await read(other, chatId)).toEqual([]);
});

test("whoever is deleting their account sees no chats, and keeps them if they change their mind", async () => {
  const { t, admin, member } = await people();
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [member.userId],
  });
  const leaving = (to: object) => t.run((ctx) => ctx.db.patch("users", member.userId, to));
  await leaving({ isActive: false, deletesAt: Date.now() + 1000 });
  await expect(chats(member)).rejects.toThrow();
  await expect(read(member, chatId)).rejects.toThrow();
  await leaving({ isActive: true, deletesAt: undefined });
  expect((await chats(member)).map((one) => one.id)).toEqual(["team", chatId]);
});

test("one reaction each, photos, answers and muting", async () => {
  const { t, head, member, other } = await people();
  await say(member, "team", "Hi");
  const [{ id: messageId }] = await read(head, "team");
  await head.asUser.mutation(api.chats.react, { messageId, as: "like" });
  await head.asUser.mutation(api.chats.react, { messageId, as: "love" });
  expect((await read(member, "team"))[0].reactions).toEqual([{ userId: head.userId, as: "love" }]);
  await head.asUser.mutation(api.chats.react, { messageId, as: null });
  expect((await read(member, "team"))[0].reactions).toEqual([]);

  const photoId = await photo(t);
  const send = (args: object) =>
    member.asUser.mutation(api.chats.send, { chatId: "team", text: "", ...args });
  await other.asUser.mutation(api.chats.setMuted, { chatId: "team", isMuted: true });
  later();
  await send({ photoId, replyTo: messageId });
  const [sent] = await read(head, "team");
  expect(sent.photo).toContain("http");
  expect(sent.answers?.text).toBe("Hi");
  const told = (await pushes(t)).filter((push) => push.body === "Esi: Photo").map((p) => p.to);
  expect(told).toContain("ExponentPushToken[Ama]");
  expect(told).not.toContain("ExponentPushToken[Yaw]");

  await expectAppError(send({}), "INVALID_ARGUMENT");
  await expectAppError(send({ photoId }), "INVALID_ARGUMENT"); // already in use
  await expectAppError(send({ photoId: await photo(t, "text/html") }), "INVALID_ARGUMENT");
  await expectAppError(send({ text: "x".repeat(2001) }), "INVALID_ARGUMENT");
});

test("deleting an account takes someone out of their groups; what they wrote stays", async () => {
  const { t, admin, member } = await people();
  const chatId = await admin.asUser.mutation(api.chats.make, {
    name: "Design",
    people: [member.userId],
  });
  await say(member, chatId, "Mine");
  await t.run((ctx) =>
    ctx.db.patch("users", member.userId, { isActive: false, deletesAt: Date.now() - 1 })
  );
  await t.mutation(internal.accountDelete.eraseDue, {});
  expect((await chat(admin, chatId))?.people).toEqual([admin.userId]);
  expect((await read(admin, chatId))[0]).toMatchObject({ text: "Mine", from: member.userId });
});
