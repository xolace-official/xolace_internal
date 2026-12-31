import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import { createTestConvex, expectAppError, insertUser } from "../test.setup";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => vi.useRealTimers());

const later = () => vi.setSystemTime(Date.now() + 60_000);
const page = { paginationOpts: { numItems: 20, cursor: null } };
const from = { version: "1.0.0", phone: "ios 26" };

/** A team of three with an admin, and someone who runs Cadence. The head's phone gets pushes. */
async function people() {
  const t = createTestConvex();
  const teamId = await t.run((ctx) => ctx.db.insert("teams", { name: "Acme", status: "active" }));
  const join = async (email: string, role: "admin" | "member") => {
    const person = await insertUser(t, { email, role });
    await t.run((ctx) => ctx.db.patch("users", person.userId, { teamId }));
    return person;
  };
  const head = await join("coo@cadence.test", "admin");
  const admin = await join("ceo@cadence.test", "admin");
  const member = await join("cto@cadence.test", "member");
  const owner = await insertUser(t, { email: "owner@cadence.test", role: "admin" });
  await t.run(async (ctx) => {
    await ctx.db.patch("teams", teamId, { headId: head.userId });
    await ctx.db.patch("users", owner.userId, { isSuperAdmin: true });
  });
  await head.asUser.mutation(api.push.savePushToken, { token: "ExponentPushToken[head]" });
  await member.asUser.mutation(api.push.savePushToken, { token: "ExponentPushToken[member]" });
  later();
  return { t, head, admin, member, owner };
}
type Person = Awaited<ReturnType<typeof people>>["head"];
type Test = Awaited<ReturnType<typeof people>>["t"];

const texts = async (who: Person, box: "received" | "sent") =>
  (await who.asUser.query(api.feedback.list, { box, ...page })).page.map((row) => row.text);
const unseen = async (who: Person) => (await who.asUser.query(api.feedback.seen, {})).unseen;
const feed = async (who: Person) => JSON.stringify(await who.asUser.query(api.activity.feed, page));
const pushes = async (t: Test) => {
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  return jobs
    .flatMap(
      (job) => (job.args[0] as { messages?: { to: string; title: string }[] }).messages ?? []
    )
    .map(({ to, title }) => [to, title]);
};

test("to one person: only the two of them read it, answer it and hear about it", async () => {
  const { t, head, admin, member, owner } = await people();
  await member.asUser.mutation(api.feedback.send, {
    kind: "suggestion",
    text: " Between us ",
    to: [head.userId],
    together: false,
    ...from,
  });
  later();
  expect(await texts(member, "sent")).toEqual(["Between us"]);
  expect(await texts(head, "received")).toEqual(["Between us"]);
  expect([await unseen(head), await unseen(member)]).toEqual([1, 0]);
  // Not another admin, nor whoever runs Cadence, anywhere.
  for (const who of [admin, owner]) {
    expect(await texts(who, "received")).toEqual([]);
    expect(await unseen(who)).toBe(0);
  }
  expect(await feed(admin)).not.toContain("Between us");
  expect(await feed(head)).toContain("Between us");
  const [{ _id: feedbackId }] = (
    await head.asUser.query(api.feedback.list, { box: "received", ...page })
  ).page;
  for (const who of [admin, owner]) {
    expect(await who.asUser.query(api.feedback.get, { feedbackId })).toBeNull();
    await expectAppError(
      who.asUser.mutation(api.feedback.reply, { feedbackId, text: "Hello" }),
      "NOT_FOUND"
    );
    await expectAppError(
      who.asUser.mutation(api.feedback.react, { feedbackId, as: "like" }),
      "NOT_FOUND"
    );
  }
  expect(await member.asUser.query(api.feedback.get, { feedbackId: "nope" })).toBeNull();

  await head.asUser.mutation(api.feedback.markSeen, {});
  later();
  await head.asUser.mutation(api.feedback.reply, { feedbackId, text: "Which screen?" });
  later();
  expect([await unseen(head), await unseen(member)]).toEqual([0, 1]);
  expect(await feed(admin)).not.toContain("Which screen?");
  await member.asUser.mutation(api.feedback.reply, { feedbackId, text: "The Board" });
  expect(await unseen(head)).toBe(1);
  const read = await head.asUser.query(api.feedback.get, { feedbackId });
  expect(read?.feedback.replies).toBe(2);
  expect(read?.replies.map((r) => [r.from.person?.name, r.from.isYou, r.text])).toEqual([
    ["coo", true, "Which screen?"],
    ["cto", false, "The Board"],
  ]);
  expect(await pushes(t)).toEqual([
    ["ExponentPushToken[head]", "Feedback from cto"],
    ["ExponentPushToken[member]", "coo replied"],
    ["ExponentPushToken[head]", "cto replied"],
  ]);
  // None of it is on the bell.
  await head.asUser.mutation(api.activity.markSeen, {});
  later();
  await member.asUser.mutation(api.feedback.reply, { feedbackId, text: "Thanks" });
  expect((await head.asUser.query(api.activity.seen, {})).unseen).toBe(0);
});

test("to Cadence: whoever runs it reads and answers it as Cadence; the head never sees it", async () => {
  const { t, head, member, owner } = await people();
  await member.asUser.mutation(api.feedback.send, {
    kind: "problem",
    text: "It froze",
    to: "cadence",
    together: false,
    ...from,
  });
  later();
  expect(await texts(head, "received")).toEqual([]);
  expect(await feed(head)).not.toContain("It froze");
  expect(await unseen(owner)).toBe(1);
  const [row] = (await owner.asUser.query(api.feedback.list, { box: "received", ...page })).page;
  expect([row.team, row.from.person?.name, row.to[0].isYou]).toEqual(["Acme", "cto", true]);
  await expectAppError(head.asUser.query(api.teams.list, {}), "FORBIDDEN");
  await owner.asUser.mutation(api.feedback.reply, { feedbackId: row._id, text: "On it" });
  await owner.asUser.mutation(api.feedback.markSeen, {});
  later();
  expect([await unseen(owner), await unseen(member), await unseen(head)]).toEqual([0, 1, 0]);
  const read = await member.asUser.query(api.feedback.get, { feedbackId: row._id });
  // By Cadence, without saying who.
  expect(read?.replies.map((r) => r.from)).toEqual([{ isYou: false, person: null }]);
  expect(JSON.stringify(read)).not.toContain("owner@cadence.test");
  expect(read?.feedback.team).toBeNull();
  expect(await feed(head)).not.toContain("On it");
  expect(await pushes(t)).toEqual([["ExponentPushToken[member]", "Cadence replied"]]);
  // Nor once they no longer run Cadence.
  await t.mutation(internal.teams.removeSuperAdmin, { email: "owner@cadence.test" });
  const after = await member.asUser.query(api.feedback.get, { feedbackId: row._id });
  expect(after?.replies.map((r) => r.from)).toEqual([{ isYou: false, person: null }]);
});

test("one reaction each: a new one takes its place, and it can be taken back", async () => {
  const { head, member } = await people();
  await member.asUser.mutation(api.feedback.send, {
    kind: "suggestion",
    text: "Bigger",
    to: [head.userId],
    together: false,
    ...from,
  });
  const [{ _id: feedbackId }] = (
    await member.asUser.query(api.feedback.list, { box: "sent", ...page })
  ).page;
  const all = async () =>
    (await member.asUser.query(api.feedback.get, { feedbackId }))?.feedback.reactions?.map(
      (r) => r.as
    );
  await head.asUser.mutation(api.feedback.react, { feedbackId, as: "like" });
  await head.asUser.mutation(api.feedback.react, { feedbackId, as: "love" });
  expect(await all()).toEqual(["love"]);
  await member.asUser.mutation(api.feedback.react, { feedbackId, as: "thanks" });
  expect(await all()).toEqual(["love", "thanks"]);
  await head.asUser.mutation(api.feedback.react, { feedbackId, as: null });
  expect(await all()).toEqual(["thanks"]);
});

test("nothing empty, never to yourself or someone gone, and nobody signed out or deactivated", async () => {
  const { t, head, member, owner } = await people();
  const gone = await insertUser(t, { email: "x@cadence.test", role: "member", isActive: false });
  const words = {
    kind: "problem" as const,
    text: "x",
    to: [head.userId],
    together: false,
    ...from,
  };
  const send = (args: object) => member.asUser.mutation(api.feedback.send, { ...words, ...args });
  await expectAppError(send({ text: "  " }), "INVALID_ARGUMENT");
  await expectAppError(send({ to: [] }), "INVALID_ARGUMENT");
  await expectAppError(send({ to: [member.userId, head.userId] }), "INVALID_ARGUMENT");
  await expectAppError(send({ to: [head.userId, gone.userId] }), "NOT_FOUND"); // on no team here
  await expectAppError(send({ to: [owner.userId] }), "NOT_FOUND");
  // Whoever runs Cadence answers; they don't send.
  await expectAppError(owner.asUser.mutation(api.feedback.send, words), "FORBIDDEN");
  for (const [who, code] of [
    [t, "UNAUTHENTICATED"],
    [gone.asUser, "ACCOUNT_INACTIVE"],
  ] as const) {
    await expectAppError(who.mutation(api.feedback.send, words), code);
    await expectAppError(who.query(api.feedback.list, { box: "sent", ...page }), code);
    await expectAppError(who.query(api.feedback.seen, {}), code);
    await expectAppError(who.mutation(api.feedback.markSeen, {}), code);
  }
});

test("to several, together: they all read it and each other's replies, and nobody else does", async () => {
  const { t, head, admin, member, owner } = await people();
  const other = await insertUser(t, { email: "coder@cadence.test", role: "member" });
  await t.run(async (ctx) => {
    const { teamId } = (await ctx.db.get("users", head.userId))!;
    await ctx.db.patch("users", other.userId, { teamId });
  });
  await member.asUser.mutation(api.feedback.send, {
    kind: "suggestion",
    text: "Shorter meetings",
    to: [head.userId, other.userId, head.userId],
    together: true,
    ...from,
  });
  later();
  const [{ _id: feedbackId, to }] = (
    await member.asUser.query(api.feedback.list, { box: "sent", ...page })
  ).page;
  expect(to.map((who) => who.person?.name)).toEqual(["coo", "coder"]);
  for (const who of [head, other]) await who.asUser.mutation(api.feedback.markSeen, {});
  later();
  await head.asUser.mutation(api.feedback.reply, { feedbackId, text: "How short?" });
  expect([await unseen(head), await unseen(other), await unseen(member)]).toEqual([0, 1, 1]);
  const read = await other.asUser.query(api.feedback.get, { feedbackId });
  expect(read?.replies.map((r) => [r.from.person?.name, r.text])).toEqual([["coo", "How short?"]]);
  for (const who of [head, other, member]) {
    expect(await feed(who)).toContain("How short?");
    expect(await feed(who)).toContain("Shorter meetings");
  }
  for (const who of [admin, owner]) {
    expect(await who.asUser.query(api.feedback.get, { feedbackId })).toBeNull();
    expect(await texts(who, "received")).toEqual([]);
  }
  expect(await feed(admin)).not.toContain("How short?");
  expect(await feed(admin)).not.toContain("Shorter meetings");
  expect(await pushes(t)).toEqual([
    ["ExponentPushToken[head]", "Feedback from cto"],
    ["ExponentPushToken[member]", "coo replied"],
  ]);
});

test("to several, each on their own: a separate one each, and nothing says who else was asked", async () => {
  const { head, admin, member } = await people();
  await member.asUser.mutation(api.feedback.send, {
    kind: "suggestion",
    text: "Shorter meetings",
    to: [head.userId, admin.userId],
    together: false,
    ...from,
  });
  later();
  expect(await texts(member, "sent")).toHaveLength(2);
  const inbox = async (who: Person) =>
    (await who.asUser.query(api.feedback.list, { box: "received", ...page })).page;
  const [[toHead], [toAdmin]] = [await inbox(head), await inbox(admin)];
  expect(toHead._id).not.toBe(toAdmin._id);
  expect(JSON.stringify(toHead)).not.toContain(admin.userId);
  expect(JSON.stringify(toAdmin)).not.toContain(head.userId);
  // Neither the answer nor what the sender writes back to one reaches the other.
  await head.asUser.mutation(api.feedback.reply, { feedbackId: toHead._id, text: "I agree" });
  await member.asUser.mutation(api.feedback.reply, { feedbackId: toHead._id, text: "Just us" });
  await member.asUser.mutation(api.feedback.react, { feedbackId: toHead._id, as: "love" });
  expect(await admin.asUser.query(api.feedback.get, { feedbackId: toHead._id })).toBeNull();
  const [still] = await inbox(admin);
  expect([still.replies, still.reactions, still.lastAt]).toEqual([0, undefined, toAdmin.lastAt]);
  for (const words of ["I agree", "Just us"]) expect(await feed(admin)).not.toContain(words);
  const sent = (await admin.asUser.query(api.activity.feed, page)).page;
  expect(JSON.stringify(sent)).not.toContain(head.userId + '":true');
});

test("one sent before anyone could write back still opens, and can be answered", async () => {
  const { t, member, owner } = await people();
  const feedbackId = await t.run((ctx) =>
    ctx.db.insert("feedback", { userId: member.userId, kind: "problem", text: "Old", ...from })
  );
  expect(await texts(owner, "received")).toEqual(["Old"]);
  await owner.asUser.mutation(api.feedback.reply, { feedbackId, text: "Fixed" });
  const read = await member.asUser.query(api.feedback.get, { feedbackId });
  expect([read?.feedback.replies, read?.replies.length]).toEqual([1, 1]);
});
