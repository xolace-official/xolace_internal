import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import {
  ACCESS_AREAS,
  ACCESS_LEVELS,
  ACCESS_OF_ROLE,
  accessOf,
  isWithin,
  lowerOf,
  setByHand,
  type Access,
} from "../lib/access";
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

const plan = (ownerId: Id<"users">, title = "A task") => ({
  title,
  description: "What it is",
  kind: "design" as const,
  acceptanceCriteria: ["It works"],
  ownerId,
  deadline: LATER,
  priority: "medium" as const,
});
const feature = {
  title: "Shop",
  description: "What it is",
  expectedResult: "Sales",
  sourceNote: "",
  deadline: LATER,
};

/** A team: its head, another admin, and two members. */
async function setup(t: TestConvex) {
  const teamId = await t.run((ctx) => ctx.db.insert("teams", { name: "Acacia", status: "active" }));
  const person = (name: string, role: "admin" | "member") =>
    insertUser(t, { email: `${name}@acacia.test`, role, teamId });
  const head = await person("head", "admin");
  await t.run((ctx) => ctx.db.patch("teams", teamId, { headId: head.userId }));
  const admin = await person("admin", "admin");
  const kojo = await person("kojo", "member");
  const esi = await person("esi", "member");
  const give = (userId: Id<"users">, access: Partial<Access>) =>
    head.asUser.mutation(api.users.setAccess, { userId, access });
  return { teamId, head, admin, kojo, esi, give };
}

describe("levels", () => {
  test("a role gives each part a level, and what's set by hand wins", () => {
    expect(accessOf({ role: "member" })).toEqual(ACCESS_OF_ROLE.member);
    expect(accessOf({ role: "member", access: { work: "edit" } })).toEqual({
      ...ACCESS_OF_ROLE.member,
      work: "edit",
    });
    for (const area of ACCESS_AREAS) {
      expect(ACCESS_OF_ROLE.admin[area], area).toBe(ACCESS_LEVELS[area].at(-1));
    }
  });

  test("comparing two people looks at every part", () => {
    const { admin, member } = ACCESS_OF_ROLE;
    expect(isWithin(member, admin)).toBe(true);
    expect(isWithin(admin, member)).toBe(false);
    const noLogs: Access = { ...admin, logs: "none" };
    expect(isWithin(member, noLogs)).toBe(false);
    expect(lowerOf(member, noLogs)).toEqual({ ...member, logs: "none" });
    expect(setByHand("member", { ...member, logs: "none" })).toEqual({ logs: "none" });
    expect(setByHand("member", member)).toBeUndefined();
  });
});

describe("setting levels", () => {
  test("only by someone who manages people, never on yourself or the head", async () => {
    const t = createTestConvex();
    const { head, admin, kojo, esi, give } = await setup(t);
    const set = (by: typeof head, userId: Id<"users">, access: Partial<Access>) =>
      by.asUser.mutation(api.users.setAccess, { userId, access });
    await expectAppError(set(kojo, esi.userId, { work: "do" }), "FORBIDDEN");
    await give(kojo.userId, { people: "invite" });
    await expectAppError(set(kojo, esi.userId, { logs: "none" }), "FORBIDDEN");
    await expectAppError(set(admin, admin.userId, { work: "see" }), "INVALID_ARGUMENT");
    await expectAppError(set(admin, head.userId, { work: "see" }), "FORBIDDEN");

    await set(admin, esi.userId, { work: "do" });
    const people = await kojo.asUser.query(api.users.list);
    expect(people.find((p) => p._id === esi.userId)?.can).toEqual({
      ...ACCESS_OF_ROLE.member,
      work: "do",
    });
    const [entry] = (
      await kojo.asUser.query(api.activity.feed, {
        paginationOpts: { numItems: 5, cursor: null },
      })
    ).page;
    expect(entry).toMatchObject({
      action: "user.access_changed",
      before: { work: "see" },
      after: { work: "do" },
    });
  });

  test("another team's people can't be reached", async () => {
    const t = createTestConvex();
    const { head } = await setup(t);
    const other = await insertUser(t, {
      email: "x@other.test",
      role: "member",
      teamId: await t.run((ctx) => ctx.db.insert("teams", { name: "Other", status: "active" })),
    });
    await expectAppError(
      head.asUser.mutation(api.users.setAccess, { userId: other.userId, access: { work: "do" } }),
      "NOT_FOUND"
    );
  });

  test("nobody gives more than they have, or touches someone who can do more", async () => {
    const t = createTestConvex();
    const { admin, kojo, esi, give } = await setup(t);
    await give(kojo.userId, { people: "manage" });
    const by = kojo.asUser;
    await expectAppError(
      by.mutation(api.users.setAccess, { userId: esi.userId, access: { work: "do" } }),
      "FORBIDDEN"
    );
    // Every way to more than they have: a role, for themselves too, a reset code, an account.
    for (const userId of [esi.userId, kojo.userId]) {
      await expectAppError(by.mutation(api.users.setRole, { userId, role: "admin" }), "FORBIDDEN");
    }
    await expectAppError(
      by.mutation(api.passwords.issueResetCode, { userId: admin.userId }),
      "FORBIDDEN"
    );
    await expectAppError(
      by.mutation(api.users.setActive, { userId: admin.userId, isActive: false }),
      "FORBIDDEN"
    );
    await expectAppError(
      by.mutation(api.users.setRole, { userId: admin.userId, role: "member" }),
      "FORBIDDEN"
    );
    // What they do have, they can give and take.
    await by.mutation(api.users.setAccess, { userId: esi.userId, access: { people: "invite" } });
    await by.mutation(api.users.setActive, { userId: esi.userId, isActive: false });
  });

  test("someone who can't see logs still manages people, but can't reach the logs that way", async () => {
    const t = createTestConvex();
    const { head, kojo, esi, give } = await setup(t);
    await give(kojo.userId, { people: "manage", work: "do", logs: "none" });
    const set = (userId: Id<"users">, access: Partial<Access>) =>
      kojo.asUser.mutation(api.users.setAccess, { userId, access });
    await set(esi.userId, { work: "do" });
    await set(esi.userId, { logs: "none" });
    await expectAppError(set(esi.userId, { logs: "see" }), "FORBIDDEN");
    await head.asUser.mutation(api.users.setAccess, {
      userId: esi.userId,
      access: { logs: "see" },
    });
    await expectAppError(
      kojo.asUser.mutation(api.passwords.issueResetCode, { userId: esi.userId }),
      "FORBIDDEN"
    );
    await kojo.asUser.mutation(api.users.setActive, { userId: esi.userId, isActive: false });
  });

  test("a new role starts afresh, and becoming the head clears any limit", async () => {
    const t = createTestConvex();
    const { teamId, head, admin, kojo, give } = await setup(t);
    await give(kojo.userId, { work: "edit", logs: "none" });
    await head.asUser.mutation(api.users.setRole, { userId: kojo.userId, role: "admin" });
    await head.asUser.mutation(api.users.setRole, { userId: kojo.userId, role: "member" });
    const access = (userId: Id<"users">) =>
      t.run(async (ctx) => (await ctx.db.get("users", userId))!.access ?? null);
    expect(await access(kojo.userId)).toBeNull();

    await give(admin.userId, { people: "see", work: "see" });
    const boss = await insertUser(t, { email: "boss@xolace.test", role: "admin" });
    await t.run((ctx) => ctx.db.patch("users", boss.userId, { isSuperAdmin: true }));
    await boss.asUser.mutation(internal.teams.applyChange, {
      teamId,
      change: { kind: "head", name: "Admin", email: "admin@acacia.test" },
    });
    expect(await access(admin.userId)).toBeNull();
  });
});

describe("tasks and features", () => {
  test("see suggests, do makes, edit changes", async () => {
    const t = createTestConvex();
    const { kojo, esi, give } = await setup(t);
    const by = kojo.asUser;
    await expectAppError(by.mutation(api.features.create, feature), "FORBIDDEN");

    await give(kojo.userId, { work: "do" });
    const featureId = await by.mutation(api.features.create, feature);
    const taskId = await by.mutation(api.tasks.create, { featureId, ...plan(esi.userId) });
    const idea = await esi.asUser.mutation(api.tasks.propose, {
      featureId,
      title: "An idea",
      description: "What it is",
      kind: "design",
      acceptanceCriteria: [],
      priority: "low",
    });
    await by.mutation(api.tasks.declineProposal, { taskId: idea, reason: "Not now" });
    await expectAppError(
      by.mutation(api.tasks.update, { taskId, ...plan(esi.userId, "Renamed") }),
      "FORBIDDEN"
    );
    await expectAppError(
      by.mutation(api.features.update, { featureId, ...feature, title: "Renamed" }),
      "FORBIDDEN"
    );

    await give(kojo.userId, { work: "edit" });
    await by.mutation(api.tasks.update, { taskId, ...plan(esi.userId, "Renamed") });
    await by.mutation(api.features.update, { featureId, ...feature, title: "Renamed" });
  });

  test("changing tasks never moves your own deadline", async () => {
    const t = createTestConvex();
    const { head, kojo, give } = await setup(t);
    await give(kojo.userId, { work: "edit" });
    const featureId = await head.asUser.mutation(api.features.create, feature);
    const taskId = await head.asUser.mutation(api.tasks.create, {
      featureId,
      ...plan(kojo.userId),
    });
    await expectAppError(
      kojo.asUser.mutation(api.tasks.update, {
        taskId,
        ...plan(kojo.userId),
        deadline: "2027-03-18",
      }),
      "FORBIDDEN"
    );
    await head.asUser.mutation(api.tasks.update, {
      taskId,
      ...plan(kojo.userId),
      deadline: "2027-03-18",
    });
  });
});

describe("finished work", () => {
  test("check says it's done; more time needs the level above", async () => {
    const t = createTestConvex();
    const { head, admin, kojo, esi, give } = await setup(t);
    await give(kojo.userId, { checks: "check" });
    await give(admin.userId, { checks: "see" });
    const featureId = await head.asUser.mutation(api.features.create, feature);
    const make = () => head.asUser.mutation(api.tasks.create, { featureId, ...plan(esi.userId) });
    const [done, slow] = [await make(), await make()];
    await esi.asUser.mutation(api.reviews.submit, {
      taskId: done,
      note: "Ready",
      proofUrl: "https://example.com/a",
    });
    const verify = (by: typeof kojo) =>
      by.asUser.mutation(api.reviews.verify, {
        taskId: done,
        decision: "approved",
        criteriaMet: [true],
      });
    await expectAppError(verify(admin), "FORBIDDEN");
    expect((await kojo.asUser.query(api.reviews.waiting)).verifications).toHaveLength(1);
    await verify(kojo);

    const requestId = await esi.asUser.mutation(api.extensions.request, {
      taskId: slow,
      newDeadline: "2027-03-25",
      reason: "More to do",
      type: "other",
    });
    const decide = () => kojo.asUser.mutation(api.extensions.decide, { requestId, approve: true });
    await expectAppError(decide(), "FORBIDDEN");
    await give(kojo.userId, { checks: "time" });
    await decide();
  });

  test("only someone who can check work chooses who checks an admin's", async () => {
    const t = createTestConvex();
    const { kojo, give } = await setup(t);
    await give(kojo.userId, { rules: "edit" });
    const set = () =>
      kojo.asUser.mutation(api.settings.set, {
        key: "adminTaskReviewer",
        value: { email: "", userId: kojo.userId },
      });
    await kojo.asUser.mutation(api.settings.set, { key: "extensionLateWindowHours", value: 48 });
    await expectAppError(set(), "FORBIDDEN");
    await give(kojo.userId, { checks: "time" });
    await set();
  });
});

describe("everyone's logs", () => {
  test("hidden, you still see your own, everywhere they show", async () => {
    const t = createTestConvex();
    const { kojo, esi, give } = await setup(t);
    await give(kojo.userId, { logs: "none" });
    for (const person of [kojo, esi]) {
      await person.asUser.mutation(api.dailyLogs.save, {
        date: DAY,
        done: "Worked",
        next: "",
        blockers: "",
        taskIds: [],
      });
    }
    await t.run(async (ctx) => {
      for (const person of [kojo, esi]) {
        const user = (await ctx.db.get("users", person.userId))!;
        await ctx.db.insert("activity", {
          teamId: user.teamId,
          entityType: "dailyLog",
          entityId: "x",
          action: "dailyLog.missed",
          after: { userId: person.userId, date: "2027-03-09" },
          timestamp: Date.now(),
        });
      }
    });
    const by = kojo.asUser;
    const day = await by.query(api.dailyLogs.day, { date: DAY });
    expect(day.people.map((person) => person.user._id)).toEqual([kojo.userId]);
    const range = (userId: string) => by.query(api.dailyLogs.range, { userId, from: DAY, to: DAY });
    expect(await range(esi.userId)).toBeNull();
    expect((await range(kojo.userId))?.logs).toHaveLength(1);

    const logsIn = async (person: typeof kojo) =>
      (
        await person.asUser.query(api.activity.feed, {
          paginationOpts: { numItems: 50, cursor: null },
        })
      ).page.filter((entry) => entry.entityType === "dailyLog").length;
    expect(await logsIn(kojo)).toBe(2);
    expect(await logsIn(esi)).toBe(4);
    await by.mutation(api.activity.markSeen, {});
    vi.advanceTimersByTime(60_000);
    await esi.asUser.mutation(api.dailyLogs.save, {
      date: DAY,
      done: "Worked more",
      next: "",
      blockers: "",
      taskIds: [],
    });
    expect((await by.query(api.activity.seen)).unseen).toBe(0);
  });
});

describe("inviting", () => {
  test("an invite never gives, or shows, more than the inviter has", async () => {
    const t = createTestConvex();
    const { head, kojo, give } = await setup(t);
    const invite = (by: typeof kojo, email: string, role: "admin" | "member") =>
      by.asUser.mutation(api.invites.create, { email, role, title: "Designer" });
    await expectAppError(invite(kojo, "a@acacia.test", "member"), "FORBIDDEN");
    await give(kojo.userId, { people: "invite", logs: "none" });
    await expectAppError(invite(kojo, "a@acacia.test", "admin"), "FORBIDDEN");
    await invite(kojo, "a@acacia.test", "member");

    // An admin's invite code would be a way in as an admin.
    const adminInvite = await invite(head, "b@acacia.test", "admin");
    expect((await kojo.asUser.query(api.invites.list)).map((i) => i.email)).toEqual([
      "a@acacia.test",
    ]);
    await expectAppError(
      kojo.asUser.mutation(api.invites.renew, { inviteId: adminInvite }),
      "NOT_FOUND"
    );
    await expectAppError(
      kojo.asUser.mutation(api.invites.revoke, { inviteId: adminInvite }),
      "NOT_FOUND"
    );

    await signUp(t, { email: "a@acacia.test", name: "Ama" });
    const ama = (await head.asUser.query(api.users.list)).find((p) => p.name === "Ama");
    expect(ama?.can).toEqual({ ...ACCESS_OF_ROLE.member, logs: "none" });
  });
});
