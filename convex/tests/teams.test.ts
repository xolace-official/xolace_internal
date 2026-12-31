import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import {
  createTestConvex,
  expectAppError,
  insertUser,
  setupAuthEnv,
  signUp,
  type TestConvex,
} from "../test.setup";

const DAY = "2027-03-10"; // a Wednesday
const LATER = "2027-03-20";

beforeAll(setupAuthEnv);
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${DAY}T09:00:00Z`));
});
afterEach(() => vi.useRealTimers());

const plan = (ownerId: Id<"users">, title: string) => ({
  title,
  description: "",
  kind: "design" as const,
  acceptanceCriteria: ["It works"],
  ownerId,
  deadline: LATER,
  priority: "medium" as const,
});

/** A team with an admin, a member, and one of everything Cadence keeps. */
async function fillTeam(t: TestConvex, name: string, teamId?: Id<"teams">) {
  const admin = await insertUser(t, { email: `admin@${name}.test`, role: "admin", teamId });
  const member = await insertUser(t, { email: `member@${name}.test`, role: "member", teamId });
  const boss = admin.asUser;
  const featureId = await boss.mutation(api.features.create, {
    title: `${name} feature`,
    description: "d",
    expectedResult: "r",
    sourceNote: "",
    deadline: LATER,
  });
  const add = (title: string) =>
    boss.mutation(api.tasks.create, { featureId, ...plan(member.userId, `${name} ${title}`) });
  const taskId = await add("task");
  const submittedId = await add("submitted");
  await member.asUser.mutation(api.reviews.submit, { taskId: submittedId, note: "done" });
  const requestId = await t.run((ctx) =>
    ctx.db.insert("extensionRequests", {
      teamId,
      taskId,
      requestedBy: member.userId,
      requestedAt: Date.now(),
      currentDeadline: Date.now(),
      requestedDeadline: Date.now() + 1,
      reason: `${name} reason`,
      type: "other",
      status: "pending",
      beyondFeatureDeadline: false,
    })
  );
  const ideaId = await member.asUser.mutation(api.tasks.propose, {
    featureId,
    title: `${name} idea`,
    description: "d",
    kind: "design",
    acceptanceCriteria: [],
    priority: "low",
  });
  const talkId = await member.asUser.mutation(api.talks.create, {
    title: `${name} talk`,
    date: DAY,
    points: [{ text: `${name} point`, forUserId: admin.userId }],
    again: [],
  });
  const pointId = await t.run(
    async (ctx) =>
      (await ctx.db.query("talkPoints").collect()).find((p) => p.text === `${name} point`)!._id
  );
  await member.asUser.mutation(api.dailyLogs.save, {
    date: DAY,
    done: `${name} log`,
    taskIds: [taskId],
  });
  await member.asUser.mutation(api.comments.add, { taskId, body: `${name} comment` });
  await member.asUser.mutation(api.feedback.send, {
    kind: "suggestion",
    to: [admin.userId],
    together: false,
    text: `${name} feedback`,
    version: "1.0.0",
    phone: "ios",
  });
  const { page: feedback } = await member.asUser.query(api.feedback.list, {
    box: "sent",
    paginationOpts: { numItems: 5, cursor: null },
  });
  const feedbackId = feedback[0]._id;
  await admin.asUser.mutation(api.feedback.reply, { feedbackId, text: `${name} reply` });
  const chatId = await boss.mutation(api.chats.make, {
    name: `${name} group`,
    people: [member.userId],
  });
  for (const id of ["team", chatId]) {
    await member.asUser.mutation(api.chats.send, { chatId: id, text: `${name} message` });
  }
  const written = await member.asUser.query(api.chats.messages, {
    chatId,
    paginationOpts: { numItems: 5, cursor: null },
  });
  const messageId = written.page[0].id;
  const inviteId = await boss.mutation(api.invites.create, {
    email: `new@${name}.test`,
    role: "member",
    title: "New",
  });
  await boss.mutation(api.settings.set, {
    key: "extensionLateWindowHours",
    value: name === "acme" ? 11 : 22,
  });
  return {
    admin,
    member,
    featureId,
    taskId,
    submittedId,
    ideaId,
    requestId,
    talkId,
    pointId,
    inviteId,
    feedbackId,
    chatId,
    messageId,
  };
}

async function twoTeams() {
  const t = createTestConvex();
  const [acmeId, birchId] = await t.run(async (ctx) => [
    await ctx.db.insert("teams", { name: "Acme", status: "active" }),
    await ctx.db.insert("teams", { name: "Birch", status: "active" }),
  ]);
  const acme = await fillTeam(t, "acme", acmeId);
  const birch = await fillTeam(t, "birch", birchId);
  return { t, acmeId, birchId, acme, birch };
}

type Client = Awaited<ReturnType<typeof insertUser>>["asUser"];

/** Everything the app can list, as one string. */
async function everythingSeen(as: Client): Promise<string> {
  const page = { numItems: 200, cursor: null };
  return JSON.stringify([
    await as.query(api.users.list, {}),
    await as.query(api.chats.list, {}),
    await as.query(api.chats.messages, { chatId: "team", paginationOpts: page }),
    await as.query(api.features.list, {}),
    await as.query(api.tasks.board, {}),
    await as.query(api.tasks.mine, {}),
    await as.query(api.tasks.proposals, {}),
    await as.query(api.extensions.pending, {}),
    await as.query(api.reviews.waiting, {}),
    await as.query(api.talks.home, {}),
    await as.query(api.dailyLogs.day, { date: DAY }),
    await as.query(api.dailyLogs.linkableTasks, { date: DAY }),
    await as.query(api.activity.feed, { paginationOpts: page }),
    await as.query(api.activity.feed, { paginationOpts: page, aboutMe: true }),
    await as.query(api.activity.lastActive, {}),
    await as.query(api.feedback.list, { box: "received", paginationOpts: page }),
    await as.query(api.feedback.list, { box: "sent", paginationOpts: page }),
    await as.query(api.settings.list, {}),
    await as.query(api.account.myData, {}),
  ]);
}

describe("one team never sees another's", () => {
  test("in any list, count or invite", async () => {
    const { acme, birch } = await twoTeams();
    for (const [mine, theirs, their] of [
      [acme, birch, "birch"],
      [birch, acme, "acme"],
    ] as const) {
      for (const who of [mine.admin, mine.member]) {
        const seen = await everythingSeen(who.asUser);
        expect(seen).toContain(their === "birch" ? "acme" : "birch"); // it does list its own
        expect(seen).not.toContain(their);
        for (const id of [theirs.admin.userId, theirs.member.userId, theirs.taskId]) {
          expect(seen).not.toContain(id);
        }
        expect(await who.asUser.query(api.tasks.waitingCount, {})).toEqual({
          proposals: 1,
          extensions: 1,
          reviews: 1,
        });
      }
      const invites = await mine.admin.asUser.query(api.invites.list, {});
      expect(invites.map((i) => i._id)).toEqual([mine.inviteId]);
    }
  });

  test("by id: another team's pages aren't there", async () => {
    const { acme, birch } = await twoTeams();
    const as = acme.admin.asUser;
    expect(await as.query(api.tasks.get, { taskId: birch.taskId })).toBeNull();
    expect(await as.query(api.features.get, { featureId: birch.featureId })).toBeNull();
    expect(await as.query(api.talks.get, { talkId: birch.talkId })).toBeNull();
    expect(await as.query(api.feedback.get, { feedbackId: birch.feedbackId })).toBeNull();
    const written = await as.query(api.chats.messages, {
      chatId: birch.chatId,
      paginationOpts: { numItems: 50, cursor: null },
    });
    expect(written.page).toEqual([]);
    expect(await as.query(api.chats.seenBy, { messageId: birch.messageId })).toBeNull();
    expect(await as.query(api.tasks.board, { featureId: birch.featureId })).toEqual([]);
    expect(await as.query(api.activity.forTask, { taskId: birch.taskId })).toEqual([]);
    const theirs = await as.query(api.activity.feed, {
      paginationOpts: { numItems: 50, cursor: null },
      actorId: birch.member.userId,
    });
    expect(theirs.page).toEqual([]);
    const range = { userId: birch.member.userId, from: DAY, to: DAY };
    expect(await as.query(api.dailyLogs.range, range)).toBeNull();
    await expectAppError(as.query(api.reviews.forTask, { taskId: birch.submittedId }), "NOT_FOUND");
    await expectAppError(as.query(api.extensions.forTask, { taskId: birch.taskId }), "NOT_FOUND");
  });

  test("an admin can't change anything in another team", async () => {
    const { t, acme, birch } = await twoTeams();
    const as = acme.admin.asUser;
    const { taskId, submittedId, ideaId, featureId, requestId, pointId, inviteId, feedbackId } =
      birch;
    const { chatId, messageId } = birch;
    const theirs = birch.member.userId;
    const mine = acme.member.userId;
    const count = () => t.run(async (ctx) => (await ctx.db.query("activity").collect()).length);
    const before = await count();
    const featureEdit = {
      title: "x",
      description: "x",
      expectedResult: "x",
      sourceNote: "",
      deadline: LATER,
    };
    const idea = {
      title: "x",
      description: "x",
      kind: "design" as const,
      acceptanceCriteria: [],
      priority: "low" as const,
    };
    const attempts = [
      () => as.mutation(api.features.update, { featureId, ...featureEdit }),
      () => as.mutation(api.features.markShipped, { featureId }),
      () => as.mutation(api.tasks.create, { featureId, ...plan(mine, "x") }),
      () =>
        as.mutation(api.tasks.create, {
          featureId: acme.featureId,
          ...plan(theirs, "their person"),
        }),
      () =>
        as.mutation(api.tasks.create, {
          featureId: acme.featureId,
          ...plan(mine, "their point"),
          talkPointId: pointId,
        }),
      () => as.mutation(api.tasks.update, { taskId, ...plan(mine, "x") }),
      () => as.mutation(api.tasks.postUpdate, { taskId, status: "in_progress", progress: 5 }),
      () => as.mutation(api.tasks.propose, { featureId, ...idea }),
      () => as.mutation(api.tasks.approveProposal, { taskId: ideaId, ...plan(mine, "x") }),
      () => as.mutation(api.tasks.declineProposal, { taskId: ideaId, reason: "x" }),
      () => as.mutation(api.comments.add, { taskId, body: "x" }),
      () =>
        as.mutation(api.extensions.request, {
          taskId,
          newDeadline: "2027-03-25",
          type: "other",
          reason: "x",
        }),
      () => as.mutation(api.extensions.decide, { requestId, approve: true }),
      () => as.mutation(api.extensions.withdraw, { requestId }),
      () => as.mutation(api.reviews.requestPeerReview, { taskId }),
      () => as.mutation(api.reviews.submit, { taskId, note: "x" }),
      () => as.mutation(api.reviews.decidePeerReview, { taskId, decision: "approved" }),
      () =>
        as.mutation(api.reviews.verify, {
          taskId: submittedId,
          decision: "approved",
          criteriaMet: [true],
        }),
      () => as.mutation(api.reviews.withdraw, { taskId: submittedId }),
      () => as.mutation(api.talks.addPoint, { talkId: birch.talkId, point: { text: "x" } }),
      () => as.mutation(api.talks.settle, { pointId, as: "dropped", note: "x" }),
      () => as.mutation(api.talks.reopen, { pointId }),
      () => as.mutation(api.chats.send, { chatId, text: "x" }),
      () => as.mutation(api.chats.send, { chatId: "team", text: "x", replyTo: messageId }),
      () => as.mutation(api.chats.react, { messageId, as: "like" }),
      () => as.mutation(api.chats.markSeen, { chatId }),
      () => as.mutation(api.chats.setMuted, { chatId, isMuted: true }),
      () => as.mutation(api.chats.rename, { chatId, name: "x" }),
      () => as.mutation(api.chats.setPicture, { chatId, storageId: null }),
      () => as.mutation(api.chats.addPeople, { chatId, people: [mine] }),
      () => as.mutation(api.chats.addPeople, { chatId: acme.chatId, people: [theirs] }),
      () => as.mutation(api.chats.removePerson, { chatId, userId: theirs }),
      () => as.mutation(api.chats.leave, { chatId }),
      () => as.mutation(api.chats.remove, { messageId }),
      () => as.mutation(api.chats.send, { chatId: "team", text: "x", taskId }),
      () => as.mutation(api.chats.make, { name: "x", people: [theirs] }),
      () => as.mutation(api.feedback.reply, { feedbackId, text: "x" }),
      () => as.mutation(api.feedback.react, { feedbackId, as: "like" }),
      () =>
        as.mutation(api.feedback.send, {
          kind: "problem",
          text: "x",
          to: [theirs],
          together: false,
          version: "1",
          phone: "ios",
        }),
      () => as.mutation(api.talks.create, { title: "x", date: DAY, points: [], again: [pointId] }),
      () =>
        as.mutation(api.talks.create, {
          title: "x",
          date: DAY,
          points: [{ text: "x", forUserId: theirs }],
          again: [],
        }),
      () => as.mutation(api.users.setActive, { userId: theirs, isActive: false }),
      () => as.mutation(api.users.setRole, { userId: theirs, role: "admin" }),
      () => as.mutation(api.passwords.issueResetCode, { userId: theirs }),
      () => as.mutation(api.invites.renew, { inviteId }),
      () => as.mutation(api.invites.revoke, { inviteId }),
    ];
    for (const attempt of attempts) await expectAppError(attempt(), "NOT_FOUND");
    await expectAppError(
      as.mutation(api.settings.set, {
        key: "adminTaskReviewer",
        value: { email: "member@birch.test", userId: theirs },
      }),
      "INVALID_ARGUMENT"
    );
    await expectAppError(
      as.mutation(api.dailyLogs.save, { date: DAY, done: "x", taskIds: [taskId] }),
      "INVALID_ARGUMENT"
    );
    expect(await count()).toBe(before);
  });
});

describe("each team stands on its own", () => {
  test("its last admin stays, however many admins other teams have", async () => {
    const { acme } = await twoTeams();
    await expectAppError(
      acme.admin.asUser.mutation(api.users.setRole, {
        userId: acme.admin.userId,
        role: "member",
      }),
      "INVALID_ARGUMENT"
    );
  });

  test("an email is in one team at most, and joining puts you in the team that invited you", async () => {
    const { t, birchId, acme } = await twoTeams();
    const invite = (email: string) =>
      acme.admin.asUser.mutation(api.invites.create, { email, role: "member", title: "x" });
    await expectAppError(invite("member@birch.test"), "CONFLICT");
    await expectAppError(invite("new@birch.test"), "CONFLICT");
    vi.useRealTimers(); // signing up hashes a password
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("invites").collect()) {
        await ctx.db.patch("invites", row._id, { expiresAt: Date.now() + 60_000 });
      }
    });
    await signUp(t, { email: "new@birch.test" });
    const joined = await t.run(async (ctx) =>
      (await ctx.db.query("users").collect()).find((u) => u.email === "new@birch.test")
    );
    expect(joined?.teamId).toBe(birchId);
  });

  test("every row and activity entry says whose it is", async () => {
    const { t } = await twoTeams();
    const missing = await t.run(async (ctx) => {
      const without = [];
      for (const table of [
        "users",
        "features",
        "tasks",
        "extensionRequests",
        "verifications",
        "dailyLogs",
        "talks",
        "talkPoints",
        "feedback",
        "feedbackPeople",
        "feedbackReplies",
        "chats",
        "chatPeople",
        "chatSeen",
        "chatMessages",
        "activity",
        "invites",
        "settings",
      ] as const) {
        const rows = await ctx.db.query(table).collect();
        if (rows.length === 0 || rows.some((r) => r.teamId === undefined)) without.push(table);
      }
      return without;
    });
    expect(missing).toEqual([]);
  });

  test("the hourly jobs reach every team, and mark their records with it", async () => {
    const { t, acmeId, birchId } = await twoTeams();
    vi.setSystemTime(new Date("2027-03-12T00:10:00Z")); // Thursday the 11th has ended
    await t.mutation(internal.teams.runForEach, { job: "recordMissed" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const missed = await t.run((ctx) => ctx.db.query("missedDays").collect());
    const thursday = missed.filter((m) => m.date === "2027-03-11").map((m) => m.teamId);
    expect(thursday.filter((id) => id === acmeId)).toHaveLength(2);
    expect(thursday.filter((id) => id === birchId)).toHaveLength(2);
    expect(missed).toHaveLength(4);
  });
});

describe("moving a deployment from before teams into its first team", () => {
  test("nothing is lost, everyone sees the same as before, and a second run changes nothing", async () => {
    const t = createTestConvex();
    const team = await fillTeam(t, "acme");
    const strip = (seen: string) => seen.replace(/"teamId":"[^"]*",?/g, "");
    const before = await everythingSeen(team.member.asUser);

    await t.mutation(internal.teams.moveIn, { name: "Acme" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const after = await everythingSeen(team.member.asUser);
    // The same, but for the entry saying the team was made.
    expect(after).toContain("team.created");
    for (const id of before.match(/"_id":"[^"]+"/g) ?? []) expect(after).toContain(id);
    expect(strip(after)).toContain("acme comment");

    const left = await t.run(async (ctx) =>
      (await ctx.db.query("activity").collect()).filter((a) => a.teamId === undefined)
    );
    expect(left).toEqual([]);
    expect(await t.mutation(internal.teams.moveIn, { name: "Acme" })).toContain("moved in 0 rows");
    await expectAppError(t.mutation(internal.teams.moveIn, { name: "Birch" }), "INVALID_ARGUMENT");
  });
});
