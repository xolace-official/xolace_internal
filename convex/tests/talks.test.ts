import { expect, test } from "vitest";

import { api } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { addDays, toDateOnly } from "../lib/dates";
import { createTestConvex, expectAppError, insertUser } from "../test.setup";

const today = toDateOnly(Date.now());
const daysAgo = (n: number) => addDays(today, -n)!;

async function team() {
  const t = createTestConvex();
  const coo = await insertUser(t, { email: "coo@cadence.test", role: "admin" });
  const cto = await insertUser(t, { email: "cto@cadence.test", role: "member" });
  const featureId = await coo.asUser.mutation(api.features.create, {
    title: "Payments",
    description: "x",
    expectedResult: "x",
    sourceNote: "",
    deadline: addDays(today, 60)!,
  });
  return { t, coo, cto, featureId };
}
type Team = Awaited<ReturnType<typeof team>>;

async function talk(
  who: Team["coo"],
  title: string,
  date: string,
  points: { text: string; forUserId?: Id<"users"> }[],
  again: Id<"talkPoints">[] = []
) {
  return await who.asUser.mutation(api.talks.create, { title, date, points, again });
}

function plan(ownerId: Id<"users">) {
  return {
    title: "Send prices",
    description: "",
    kind: "content" as const,
    acceptanceCriteria: ["Sent"],
    ownerId,
    deadline: addDays(today, 7)!,
    priority: "medium" as const,
  };
}

test("a talk's points stay on the list, oldest first, until they're settled", async () => {
  const { coo, cto } = await team();
  await talk(cto, "Beta plan", today, [{ text: "Hire a designer?" }]);
  const monday = await talk(coo, "Monday meeting", daysAgo(8), [
    { text: "Who pays for hosting?" },
    { text: "New logo", forUserId: cto.userId },
  ]);
  const { points, talks } = await cto.asUser.query(api.talks.home, {});
  expect(points.map((p) => p.text)).toEqual([
    "Who pays for hosting?",
    "New logo",
    "Hire a designer?",
  ]);
  expect(points[1].forUser?._id).toBe(cto.userId);
  expect(talks.map((x) => [x.title, x.done, x.total])).toEqual([
    ["Beta plan", 0, 1],
    ["Monday meeting", 0, 2],
  ]);

  await cto.asUser.mutation(api.talks.settle, {
    pointId: points[0]._id,
    as: "decided",
    note: " We do ",
  });
  await expectAppError(
    coo.asUser.mutation(api.talks.settle, { pointId: points[0]._id, as: "dropped", note: "No" }),
    "INVALID_ARGUMENT"
  );
  await expectAppError(
    coo.asUser.mutation(api.talks.settle, { pointId: points[1]._id, as: "dropped", note: " " }),
    "INVALID_ARGUMENT"
  );
  const one = await coo.asUser.query(api.talks.get, { talkId: monday });
  expect(one?.points[0]).toMatchObject({ status: "decided", note: "We do" });
  expect(one?.points[0].settler?._id).toBe(cto.userId);
  expect((await coo.asUser.query(api.talks.home, {})).points).toHaveLength(2);

  await coo.asUser.mutation(api.talks.reopen, { pointId: points[0]._id });
  const back = (await coo.asUser.query(api.talks.home, {})).points[0];
  expect(back).toMatchObject({ text: "Who pays for hosting?", status: "open" });
  expect(back.note).toBeUndefined();
});

test("a point brought up again is the same point, in both talks", async () => {
  const { coo } = await team();
  const first = await talk(coo, "First", daysAgo(3), [{ text: "Hosting" }]);
  const [point] = (await coo.asUser.query(api.talks.home, {})).points;
  const second = await talk(coo, "Second", today, [], [point._id, point._id]);
  // An older talk written down late moves back when it first came up.
  await talk(coo, "Older", daysAgo(9), [], [point._id]);
  const home = await coo.asUser.query(api.talks.home, {});
  expect(home.points).toHaveLength(1);
  expect(home.points[0]).toMatchObject({ timesTalked: 3, firstDate: daysAgo(9) });
  await coo.asUser.mutation(api.talks.settle, { pointId: point._id, as: "dropped", note: "Free" });
  for (const talkId of [first, second]) {
    const found = await coo.asUser.query(api.talks.get, { talkId });
    expect(found?.points.map((p) => p.status)).toEqual(["dropped"]);
  }
  await expectAppError(talk(coo, "Third", today, [], [point._id]), "INVALID_ARGUMENT");
});

test("a point made a task is done only once the task is verified", async () => {
  const { t, coo, cto, featureId } = await team();
  await talk(coo, "Meeting", today, [{ text: "Send prices", forUserId: cto.userId }]);
  const [point] = (await coo.asUser.query(api.talks.home, {})).points;
  const taskId = await coo.asUser.mutation(api.tasks.create, {
    featureId,
    ...plan(cto.userId),
    talkPointId: point._id,
  });
  await expectAppError(
    coo.asUser.mutation(api.tasks.create, {
      featureId,
      ...plan(cto.userId),
      talkPointId: point._id,
    }),
    "INVALID_ARGUMENT"
  );
  await expectAppError(
    cto.asUser.mutation(api.talks.settle, { pointId: point._id, as: "decided", note: "x" }),
    "INVALID_ARGUMENT"
  );
  expect((await cto.asUser.query(api.talks.home, {})).points[0]).toMatchObject({
    status: "task",
    task: { _id: taskId, owner: { _id: cto.userId } },
  });
  await cto.asUser.mutation(api.reviews.submit, { taskId, note: "Sent" });
  await coo.asUser.mutation(api.reviews.verify, {
    taskId,
    decision: "approved",
    criteriaMet: [true],
  });
  const home = await cto.asUser.query(api.talks.home, {});
  expect(home.points).toEqual([]);
  expect(home.talks[0]).toMatchObject({ done: 1, total: 1 });
  expect(await t.run((ctx) => ctx.db.get("talkPoints", point._id))).toMatchObject({
    status: "done",
  });
});

test("a member's idea from a point goes back on the list when it's declined", async () => {
  const { coo, cto, featureId } = await team();
  await talk(cto, "Chat", today, [{ text: "Dark mode" }]);
  const [point] = (await cto.asUser.query(api.talks.home, {})).points;
  const taskId = await cto.asUser.mutation(api.tasks.propose, {
    featureId,
    title: "Dark mode",
    description: "People ask",
    kind: "design",
    acceptanceCriteria: [],
    priority: "low",
    talkPointId: point._id,
  });
  expect((await cto.asUser.query(api.talks.home, {})).points[0].status).toBe("task");
  await coo.asUser.mutation(api.tasks.declineProposal, { taskId, reason: "Not now" });
  const [again] = (await cto.asUser.query(api.talks.home, {})).points;
  expect(again.status).toBe("open");
  expect(again.task).toBeNull();
});

test("bad talks are refused, and a talk can take one more point", async () => {
  const { t, coo, cto } = await team();
  const point = [{ text: "Something" }];
  await expectAppError(talk(coo, " ", today, point), "INVALID_ARGUMENT");
  await expectAppError(talk(coo, "Later", addDays(today, 1)!, point), "INVALID_ARGUMENT");
  await expectAppError(talk(coo, "When", "2026-13-40", point), "INVALID_ARGUMENT");
  await expectAppError(talk(coo, "Empty", today, []), "INVALID_ARGUMENT");
  await expectAppError(talk(coo, "Blank", today, [{ text: "  " }]), "INVALID_ARGUMENT");
  await expectAppError(
    talk(
      coo,
      "Long",
      today,
      Array.from({ length: 31 }, () => point[0])
    ),
    "INVALID_ARGUMENT"
  );
  const gone = await insertUser(t, { email: "x@cadence.test", role: "member", isActive: false });
  await expect(talk(coo, "Gone", today, [{ text: "x", forUserId: gone.userId }])).rejects.toThrow();
  await expect(t.query(api.talks.home, {})).rejects.toThrow();
  await expect(gone.asUser.query(api.talks.home, {})).rejects.toThrow();
  expect(await coo.asUser.query(api.talks.get, { talkId: "nonsense" })).toBeNull();

  const talkId = await talk(coo, "Chat", today, point);
  await cto.asUser.mutation(api.talks.addPoint, { talkId, point: { text: "One more" } });
  expect((await coo.asUser.query(api.talks.get, { talkId }))?.points).toHaveLength(2);
  const log = await t.run((ctx) => ctx.db.query("activity").order("desc").take(2));
  expect(log.map((entry) => entry.action)).toEqual(["talk.point_added", "talk.created"]);
});

test("the person a point is for gets one push, and never the author", async () => {
  const { t, coo, cto } = await team();
  await coo.asUser.mutation(api.push.savePushToken, { token: "ExponentPushToken[coo]" });
  await cto.asUser.mutation(api.push.savePushToken, { token: "ExponentPushToken[cto]" });
  const talkId = await talk(coo, "Monday meeting", today, [
    { text: "New logo", forUserId: cto.userId },
    { text: "Mine", forUserId: coo.userId },
    { text: "All of us" },
  ]);
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const sent = jobs.flatMap((job) => (job.args[0] as { messages?: object[] }).messages ?? []);
  expect(sent).toEqual([
    {
      to: "ExponentPushToken[cto]",
      title: "For you, from Monday meeting",
      body: "New logo",
      url: `/talks/${talkId}`,
    },
  ]);
});

/** Sends a task to be checked, and approves it. */
async function finish(owner: Team["coo"], checker: Team["coo"], taskId: Id<"tasks">) {
  await owner.asUser.mutation(api.reviews.submit, { taskId, note: "Sent" });
  await checker.asUser.mutation(api.reviews.verify, {
    taskId,
    decision: "approved",
    criteriaMet: [true],
  });
}

test("a point made a task for several people is done once they all are, in any order", async () => {
  const { t, coo, cto, featureId } = await team();
  const cmo = await insertUser(t, { email: "cmo@cadence.test", role: "member" });
  const ceo = await insertUser(t, { email: "ceo@cadence.test", role: "member" });
  for (const order of [
    [0, 1, 2],
    [2, 0, 1],
    [1, 2, 0],
  ]) {
    await talk(coo, "Meeting", today, [{ text: "Send prices" }]);
    const [point] = (await coo.asUser.query(api.talks.home, {})).points;
    await coo.asUser.mutation(api.tasks.create, {
      featureId,
      ...plan(cto.userId),
      alsoFor: [{ ownerId: cmo.userId }, { ownerId: ceo.userId }],
      talkPointId: point._id,
    });
    const { taskIds } = (await t.run((ctx) => ctx.db.get("talkPoints", point._id)))!;
    expect(taskIds).toHaveLength(3);
    const people = [cto, cmo, ceo];
    for (const [done, i] of order.entries()) {
      const [waiting] = (await coo.asUser.query(api.talks.home, {})).points;
      expect(waiting).toMatchObject({ status: "task", shared: { done, total: 3 } });
      expect(waiting.task?.status).not.toBe("verified");
      await finish(people[i], coo, taskIds![i]);
    }
    expect((await coo.asUser.query(api.talks.home, {})).points).toEqual([]);
  }
});

test("an idea from a point, approved for several people, waits for them all", async () => {
  const { t, coo, cto, featureId } = await team();
  const cmo = await insertUser(t, { email: "cmo@cadence.test", role: "member" });
  await talk(cto, "Chat", today, [{ text: "Send prices" }]);
  const [point] = (await cto.asUser.query(api.talks.home, {})).points;
  const taskId = await cto.asUser.mutation(api.tasks.propose, {
    featureId,
    title: "Send prices",
    description: "People ask",
    kind: "content",
    acceptanceCriteria: [],
    priority: "low",
    talkPointId: point._id,
  });
  await coo.asUser.mutation(api.tasks.approveProposal, {
    taskId,
    ...plan(cto.userId),
    alsoFor: [{ ownerId: cmo.userId }],
  });
  await finish(cto, coo, taskId);
  const [waiting] = (await coo.asUser.query(api.talks.home, {})).points;
  expect(waiting).toMatchObject({
    shared: { done: 1, total: 2 },
    task: { owner: { name: "cmo" } },
  });
  await finish(cmo, coo, waiting.task!._id);
  expect((await coo.asUser.query(api.talks.home, {})).points).toEqual([]);
});
