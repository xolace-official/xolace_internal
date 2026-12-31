import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import {
  createTestConvex,
  expectAppError,
  givePicture,
  insertUser,
  inviteCodeFor,
  setupAuthEnv,
  signIn,
  signUp,
  type TestConvex,
} from "../test.setup";
import { fakeStream } from "./fake.stream";

const PASSWORD = "correct-horse-battery";
const DAY = 24 * 60 * 60 * 1000;
let emails: { to: string; subject: string; html: string }[] = [];

beforeAll(setupAuthEnv);
beforeEach(() => {
  emails = [];
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-10T09:00:00Z")); // a Wednesday
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_FROM_EMAIL = "hello@cadence.test";
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as never;
    if (!url.includes("resend")) {
      return Response.json({ data: (body as unknown[]).map(() => ({ status: "ok" })) });
    }
    const { to, subject, html } = body as { to: string[]; subject: string; html: string };
    emails.push({ to: to[0], subject, html });
    return Response.json({ id: "x" });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM_EMAIL;
});

const deliver = (t: TestConvex) => t.finishInProgressScheduledFunctions();
/** Runs what's due now, without letting time pass. */
async function settle(t: TestConvex) {
  for (let i = 0; i < 60; i++) {
    vi.advanceTimersByTime(1);
    await deliver(t);
  }
}
const teamOf = (t: TestConvex, id: Id<"teams">) => t.run((ctx) => ctx.db.get("teams", id));

async function as(t: TestConvex, email: string) {
  const user = await t.run(async (ctx) =>
    (await ctx.db.query("users").collect()).find((u) => u.email === email)
  );
  if (user === undefined) throw new Error(`no ${email}`);
  return { userId: user._id, asUser: t.withIdentity({ subject: `${user._id}|test-session` }) };
}

/** Whoever runs Cadence: invited from the CLI, on no team, with a password. */
async function start() {
  const t = createTestConvex();
  await t.mutation(internal.teams.inviteSuperAdmin, { email: "Boss@xolace.test", name: "Boss" });
  await settle(t);
  await signUp(t, { email: "boss@xolace.test", name: "Boss" });
  await settle(t);
  emails = [];
  return { t, boss: await as(t, "boss@xolace.test") };
}

async function newTeam(t: TestConvex, boss: Awaited<ReturnType<typeof as>>, name = "Acacia") {
  const teamId = await boss.asUser.mutation(api.teams.create, {
    name,
    headName: "Ama Boateng",
    headEmail: `Ama@${name.toLowerCase()}.test`,
  });
  await settle(t);
  return teamId;
}

/** The same, with its head joined and everything filled in. */
async function readyTeam(t: TestConvex, boss: Awaited<ReturnType<typeof as>>, name = "Acacia") {
  const teamId = await newTeam(t, boss, name);
  const email = `ama@${name.toLowerCase()}.test`;
  await signUp(t, { email, name: "Ama B" });
  const head = await as(t, email);
  await givePicture(t, head.userId);
  await head.asUser.mutation(api.myTeam.saveProfile, { title: "CEO", about: "" });
  await head.asUser.mutation(api.myTeam.saveTeam, { name, about: "Snacks" });
  await head.asUser.mutation(api.myTeam.finishSetup, { phone: "", email: "", domain: "" });
  await head.asUser.mutation(api.myTeam.seenReady, {});
  await settle(t);
  return { teamId, head };
}

describe("the super admin", () => {
  test("is invited from the command line, joins confirmed, and is on no team", async () => {
    const t = createTestConvex();
    await t.mutation(internal.teams.inviteSuperAdmin, { email: "boss@xolace.test", name: "Boss" });
    await settle(t);
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({
      to: "boss@xolace.test",
      subject: "Your account to run Cadence",
    });
    const code = (await inviteCodeFor(t, "boss@xolace.test"))!;
    expect(await t.mutation(api.invites.open, { email: "boss@xolace.test", code })).toEqual({
      isHead: false,
      isSuperAdmin: true,
      name: "Boss",
      teamName: "",
    });
    await signUp(t, { email: "boss@xolace.test", name: "Boss" });
    const boss = await as(t, "boss@xolace.test");
    expect(await boss.asUser.query(api.users.me, {})).toMatchObject({
      isSuperAdmin: true,
      team: null,
      needsProfile: false,
      needsEmailConfirm: false,
    });
    expect(await boss.asUser.query(api.teams.list, {})).toEqual([]);
    // What a team has isn't theirs to use.
    await expectAppError(boss.asUser.query(api.tasks.board, {}), "FORBIDDEN");
    await expectAppError(boss.asUser.query(api.users.list, {}), "FORBIDDEN");
    await expectAppError(
      boss.asUser.mutation(api.dailyLogs.save, { date: "2027-03-10", done: "x", taskIds: [] }),
      "FORBIDDEN"
    );
    await expectAppError(
      boss.asUser.mutation(api.invites.create, {
        email: "x@x.test",
        role: "member",
        title: "X",
      }),
      "FORBIDDEN"
    );
    // The hourly jobs for "no team" leave them alone.
    expect(await t.mutation(internal.dailyLogs.recordMissed, {})).toBe(0);
    vi.setSystemTime(new Date("2027-03-12T09:00:00Z"));
    expect(await t.mutation(internal.dailyLogs.recordMissed, {})).toBe(0);
    await expectAppError(t.mutation(internal.teams.moveIn, { name: "X" }), "INVALID_ARGUMENT");
  });

  test("is never someone on a team: neither email can be used for both", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const invite = (email: string) =>
      t.mutation(internal.teams.inviteSuperAdmin, { email, name: "New" });
    await expectAppError(invite("ama@acacia.test"), "CONFLICT");
    await expectAppError(
      boss.asUser.mutation(api.teams.create, {
        name: "Mine",
        headName: "Boss",
        headEmail: "boss@xolace.test",
      }),
      "CONFLICT"
    );
    // An ordinary invite gives way, and the team sees it went.
    await head.asUser.mutation(api.invites.create, {
      email: "k@acacia.test",
      role: "member",
      title: "Dev",
    });
    await invite("k@acacia.test");
    expect(await head.asUser.query(api.invites.list, {})).not.toContainEqual(
      expect.objectContaining({ email: "k@acacia.test", usedAt: undefined })
    );
    await expectAppError(
      head.asUser.mutation(api.invites.create, {
        email: "k@acacia.test",
        role: "member",
        title: "Dev",
      }),
      "CONFLICT"
    );
    // A flag left on someone who is on a team gives them nothing, and can be taken off.
    await t.run((ctx) => ctx.db.patch("users", head.userId, { isSuperAdmin: true }));
    expect((await head.asUser.query(api.users.me, {}))?.isSuperAdmin).toBe(false);
    await expectAppError(head.asUser.query(api.teams.list, {}), "FORBIDDEN");
    await t.mutation(internal.teams.removeSuperAdmin, { email: "ama@acacia.test" });
    expect(await head.asUser.query(api.users.me, {})).toMatchObject({
      isActive: true,
      team: { headId: head.userId },
    });
    expect((await teamOf(t, teamId))?.status).toBe("active");
  });

  test("can be taken away, which switches the account off", async () => {
    const { t } = await start();
    await t.mutation(internal.teams.removeSuperAdmin, { email: "boss@xolace.test" });
    await expectAppError(signIn(t, { email: "boss@xolace.test" }), "ACCOUNT_INACTIVE");
  });

  test("nobody else can use any of it: not a head, an admin, a member or someone signed out", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const member = await insertUser(t, { email: "m@acacia.test", role: "member", teamId });
    for (const who of [head.asUser, member.asUser, t]) {
      const code = who === t ? "UNAUTHENTICATED" : "FORBIDDEN";
      const calls = [
        () => who.query(api.teams.list, {}),
        () => who.query(api.teams.get, { teamId }),
        () => who.query(api.users.ofTeam, { teamId }),
        () => who.query(api.users.oneOfTeam, { userId: head.userId }),
        () => who.mutation(api.teams.create, { name: "X", headName: "Y", headEmail: "y@y.test" }),
        () => who.mutation(api.teams.rename, { teamId, name: "Mine" }),
        () => who.mutation(api.teams.emailHeadAgain, { teamId }),
        () => who.mutation(api.teams.start, { teamId }),
        () =>
          who.action(api.teams.change, {
            teamId,
            password: PASSWORD,
            change: { kind: "close" },
          }),
        () => who.mutation(internal.teams.applyChange, { teamId, change: { kind: "close" } }),
      ];
      for (const call of calls) await expectAppError(call(), code);
    }
    expect((await teamOf(t, teamId))?.status).toBe("active");
  });

  test("sees each team's people and their logs; a head still sees only their own team's", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const other = await readyTeam(t, boss, "Volta");
    await head.asUser.mutation(api.dailyLogs.save, {
      date: "2027-03-10",
      done: "Baked bread",
      taskIds: [],
    });
    const range = { userId: head.userId, from: "2027-03-08", to: "2027-03-10" };
    expect((await boss.asUser.query(api.dailyLogs.range, range))?.logs[0].done).toBe("Baked bread");
    expect(await other.head.asUser.query(api.dailyLogs.range, range)).toBeNull();
    expect(await boss.asUser.query(api.users.ofTeam, { teamId })).toMatchObject([
      { email: "ama@acacia.test", title: "CEO" },
    ]);
    expect(await boss.asUser.query(api.users.oneOfTeam, { userId: head.userId })).toMatchObject({
      person: { name: "Ama B" },
      headId: head.userId,
      activeAdmins: 1,
      isReviewer: false,
    });
    expect(await boss.asUser.query(api.users.ofTeam, { teamId: "nope" })).toEqual([]);
    expect(await boss.asUser.query(api.users.oneOfTeam, { userId: "nope" })).toBeNull();
    // Nor is anyone who runs Cadence a person of some team.
    expect(await boss.asUser.query(api.users.oneOfTeam, { userId: boss.userId })).toBeNull();
    expect(
      await boss.asUser.query(api.dailyLogs.range, { ...range, userId: boss.userId })
    ).toBeNull();
    expect(await boss.asUser.query(api.teams.get, { teamId: "nope" })).toBeNull();
  });

  test("manages anyone but a head, and the team sees it done", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const { userId } = await insertUser(t, { email: "m@acacia.test", role: "member", teamId });
    const { asUser } = boss;
    await asUser.mutation(api.users.setAccess, { userId, access: { work: "edit" } });
    await asUser.mutation(api.users.setRole, { userId, role: "admin" });
    await asUser.mutation(api.users.setActive, { userId, isActive: false });
    const feed = await head.asUser.query(api.activity.feed, {
      paginationOpts: { numItems: 20, cursor: null },
    });
    for (const action of ["user.access_changed", "user.role_changed", "user.deactivated"]) {
      // Done by Cadence, as everything they do is.
      expect(feed.page.find((item) => item.action === action)?.actor).toBeNull();
    }
    // A head is changed by choosing another.
    const its = { userId: head.userId };
    await expectAppError(
      asUser.mutation(api.users.setActive, { ...its, isActive: false }),
      "FORBIDDEN"
    );
    await expectAppError(
      asUser.mutation(api.users.setRole, { ...its, role: "member" }),
      "FORBIDDEN"
    );
    await expectAppError(asUser.mutation(api.passwords.issueResetCode, its), "FORBIDDEN");
    await expectAppError(
      asUser.mutation(api.users.setActive, { userId: boss.userId, isActive: false }),
      "NOT_FOUND"
    );
  });
});

describe("a new team", () => {
  test("emails its head, who joins confirmed, with the name and email that were given", async () => {
    const { t, boss } = await start();
    const teamId = await newTeam(t, boss);
    expect(emails).toHaveLength(1);
    const code = (await inviteCodeFor(t, "ama@acacia.test"))!;
    expect(emails[0].to).toBe("ama@acacia.test");
    expect(emails[0].subject).toBe("Set up Acacia on Cadence");
    expect(emails[0].html).toContain("/setup#email=ama%40acacia.test");

    // The code was emailed, so nobody else gets to see it: having it proves the address.
    const row = (await boss.asUser.query(api.teams.list, {})).find((r) => r._id === teamId);
    expect(row).toMatchObject({
      status: "setup",
      people: 0,
      invited: { name: "Ama Boateng", emailStatus: "sent", code: null, emailedAt: Date.now() - 60 },
    });
    expect(await t.mutation(api.invites.open, { email: "AMA@acacia.test", code })).toEqual({
      isHead: true,
      isSuperAdmin: false,
      name: "Ama Boateng",
      teamName: "Acacia",
    });
    expect(
      await t.mutation(api.invites.open, { email: "ama@acacia.test", code: "WRONG" })
    ).toBeNull();

    await signUp(t, { email: "ama@acacia.test", name: "Ama B" });
    const head = await as(t, "ama@acacia.test");
    expect(await head.asUser.query(api.users.me, {})).toMatchObject({
      name: "Ama B",
      email: "ama@acacia.test",
      needsEmailConfirm: false,
      needsProfile: false,
      isSuperAdmin: false,
      team: { status: "setup", setupStep: 2, headId: head.userId },
    });
  });

  test("shows the code to pass on only when the email didn't go", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", async () => new Response("no", { status: 500 }));
    const { t, boss } = await start();
    const teamId = await newTeam(t, boss);
    const row = await boss.asUser.query(api.teams.get, { teamId });
    expect(row?.invited).toMatchObject({ emailStatus: "failed" });
    expect(row?.invited?.code).toBe(await inviteCodeFor(t, "ama@acacia.test"));
    // Someone passed it on, so the address still has to be confirmed.
    await signUp(t, { email: "ama@acacia.test" });
    const head = await as(t, "ama@acacia.test");
    expect((await head.asUser.query(api.users.me, {}))?.needsEmailConfirm).toBe(true);
    vi.restoreAllMocks();
  });

  test("emailing again makes a new code, and the old one stops working", async () => {
    const { t, boss } = await start();
    const teamId = await newTeam(t, boss);
    const old = (await inviteCodeFor(t, "ama@acacia.test"))!;
    await boss.asUser.mutation(api.teams.emailHeadAgain, { teamId });
    await settle(t);
    expect(emails).toHaveLength(2);
    expect(await t.mutation(api.invites.open, { email: "ama@acacia.test", code: old })).toBeNull();
    await signUp(t, { email: "ama@acacia.test" });
    await expectAppError(
      boss.asUser.mutation(api.teams.emailHeadAgain, { teamId }),
      "INVALID_ARGUMENT"
    );
  });

  test("a wrong name, email or an email already in use is refused, leaving no team behind", async () => {
    const { t, boss } = await start();
    await newTeam(t, boss);
    const good = { name: "Volta", headName: "Kofi", headEmail: "kofi@volta.test" };
    for (const [bad, code] of [
      [{ ...good, name: " " }, "INVALID_ARGUMENT"],
      [{ ...good, headName: "" }, "INVALID_ARGUMENT"],
      [{ ...good, headEmail: "kofi" }, "INVALID_ARGUMENT"],
      [{ ...good, headEmail: "boss@xolace.test" }, "CONFLICT"],
      [{ ...good, headEmail: "ama@acacia.test" }, "CONFLICT"],
    ] as const) {
      await expectAppError(boss.asUser.mutation(api.teams.create, bad), code);
    }
    expect(await t.run(async (ctx) => (await ctx.db.query("teams").collect()).length)).toBe(1);
  });

  test("can't be used until every step is done, and picks up where its head stopped", async () => {
    const { t, boss } = await start();
    const teamId = await newTeam(t, boss);
    await signUp(t, { email: "ama@acacia.test" });
    const { asUser: head, userId } = await as(t, "ama@acacia.test");
    const invite = { email: "k@acacia.test", role: "member" as const, title: "Designer" };

    const closed = async () => {
      await expectAppError(head.mutation(api.invites.create, invite), "TEAM_NOT_OPEN");
      await expectAppError(head.query(api.tasks.board, {}), "TEAM_NOT_OPEN");
      await expectAppError(head.query(api.users.list, {}), "TEAM_NOT_OPEN");
      await expectAppError(head.query(api.myTeam.get, {}), "TEAM_NOT_OPEN");
      await expectAppError(head.mutation(api.myTeam.update, { name: "X" }), "TEAM_NOT_OPEN");
    };
    await closed();
    const reach = { phone: "", email: "", domain: "" };
    // The last step can't be jumped to, and what they do is needed.
    await expectAppError(head.mutation(api.myTeam.finishSetup, reach), "INVALID_ARGUMENT");
    await expectAppError(
      head.mutation(api.myTeam.saveProfile, { title: " ", about: "" }),
      "INVALID_ARGUMENT"
    );
    // Nor is a picture optional.
    await expectAppError(
      head.mutation(api.myTeam.saveProfile, { title: "CEO", about: "I plan" }),
      "INVALID_ARGUMENT"
    );
    await givePicture(t, userId);
    await head.mutation(api.myTeam.saveProfile, { title: "CEO", about: "I plan" });
    await expectAppError(head.mutation(api.myTeam.finishSetup, reach), "INVALID_ARGUMENT");
    await closed();
    await expectAppError(
      head.mutation(api.myTeam.saveTeam, { name: "", about: "" }),
      "INVALID_ARGUMENT"
    );
    await head.mutation(api.myTeam.saveTeam, { name: "Acacia Foods", about: "Snacks" });
    // Going back to an earlier step doesn't lose the later ones.
    await head.mutation(api.myTeam.saveProfile, { title: "Founder", about: "I plan" });
    expect((await head.query(api.users.me, {}))?.team?.setupStep).toBe(4);
    await closed();
    for (const bad of [
      { ...reach, phone: "call me" },
      { ...reach, email: "nope" },
      { ...reach, domain: "nope" },
      { ...reach, domain: "gmail.com" },
    ]) {
      await expectAppError(head.mutation(api.myTeam.finishSetup, bad), "INVALID_ARGUMENT");
    }
    await head.mutation(api.myTeam.finishSetup, {
      phone: "+233 20 000 0000",
      email: "Hello@Acacia.test",
      domain: "@Acacia.test",
    });

    expect((await head.query(api.users.me, {}))?.team).toMatchObject({
      name: "Acacia Foods",
      status: "active",
      setupStep: 5,
    });
    await head.mutation(api.myTeam.seenReady, {});
    expect((await head.query(api.users.me, {}))?.team?.setupStep).toBeNull();
    expect(await head.query(api.myTeam.get, {})).toMatchObject({
      name: "Acacia Foods",
      about: "Snacks",
      email: "hello@acacia.test",
      domain: "acacia.test",
      isHead: true,
      head: { _id: userId },
    });
    await head.mutation(api.invites.create, invite);
    await expectAppError(head.mutation(api.myTeam.finishSetup, reach), "TEAM_NOT_OPEN");
    expect((await teamOf(t, teamId))?.status).toBe("active");
  });
});

describe("a team's own details", () => {
  test("only its head changes them, and only its domain can be invited", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const admin = await insertUser(t, { email: "a@acacia.test", role: "admin", teamId });
    await expectAppError(admin.asUser.mutation(api.myTeam.update, { name: "Mine" }), "FORBIDDEN");
    await expectAppError(admin.asUser.mutation(api.myTeam.logoUploadUrl, {}), "FORBIDDEN");
    await expectAppError(
      admin.asUser.mutation(api.myTeam.setLogo, { storageId: null }),
      "FORBIDDEN"
    );
    await expectAppError(admin.asUser.action(api.teamCopy.make, {}), "FORBIDDEN");

    await head.asUser.mutation(api.myTeam.update, { domain: "acacia.test" });
    const invite = { role: "member" as const, title: "New" };
    for (const email of ["x@other.test", "x@evilacacia.test", "x@acacia.test.evil.test"]) {
      const error = await expectAppError(
        admin.asUser.mutation(api.invites.create, { ...invite, email }),
        "INVALID_ARGUMENT"
      );
      expect(error?.message).toBe("Only acacia.test emails can join this team.");
    }
    await admin.asUser.mutation(api.invites.create, { ...invite, email: "x@acacia.test" });
    await head.asUser.mutation(api.myTeam.update, { domain: "" });
    await admin.asUser.mutation(api.invites.create, { ...invite, email: "x@other.test" });
    expect(await admin.asUser.query(api.myTeam.get, {})).toMatchObject({
      isHead: false,
      byCadence: [],
    });
  });

  test("a logo can't be someone's picture, nor the other way round", async () => {
    const { t, boss } = await start();
    const { head } = await readyTeam(t, boss);
    const photo = async () =>
      await t.run(async (ctx) => {
        return await ctx.storage.store(new Blob(["x"], { type: "image/png" }));
      });
    const one = await photo();
    await head.asUser.mutation(api.myTeam.setLogo, { storageId: one });
    await expectAppError(
      head.asUser.mutation(api.account.setPicture, { storageId: one }),
      "INVALID_ARGUMENT"
    );
    const two = await photo();
    await head.asUser.mutation(api.account.setPicture, { storageId: two });
    await expectAppError(
      head.asUser.mutation(api.myTeam.setLogo, { storageId: two }),
      "INVALID_ARGUMENT"
    );
  });
});

describe("the head", () => {
  test("hands over with their password, to someone on the team, and stays an admin", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const kofi = await insertUser(t, { email: "kofi@acacia.test", role: "member", teamId });
    const give = (userId: Id<"users">, password = PASSWORD) =>
      head.asUser.action(api.myTeam.handOver, { userId, password });
    await expectAppError(give(kofi.userId, "wrong-password"), "INVALID_ARGUMENT");
    await expectAppError(give(boss.userId), "NOT_FOUND");
    await expectAppError(give(head.userId), "INVALID_ARGUMENT");
    await give(kofi.userId);
    expect((await teamOf(t, teamId))?.headId).toBe(kofi.userId);
    const [now, before] = await t.run(async (ctx) => [
      await ctx.db.get("users", kofi.userId),
      await ctx.db.get("users", head.userId),
    ]);
    expect([now?.role, before?.role]).toEqual(["admin", "admin"]);
    await expectAppError(give(head.userId), "FORBIDDEN");
  });

  test("can't be demoted or deactivated by the team's other admins", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const { asUser } = await insertUser(t, { email: "a@acacia.test", role: "admin", teamId });
    const { userId } = head;
    await expectAppError(
      asUser.mutation(api.users.setRole, { userId, role: "member" }),
      "FORBIDDEN"
    );
    await expectAppError(
      asUser.mutation(api.users.setActive, { userId, isActive: false }),
      "FORBIDDEN"
    );
    await expectAppError(asUser.mutation(api.passwords.issueResetCode, { userId }), "FORBIDDEN");
  });

  test("a new one chosen by the super admin takes over at once, or when they join", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const kofi = await insertUser(t, { email: "kofi@acacia.test", role: "member", teamId });
    const choose = (email: string, password = PASSWORD) =>
      boss.asUser.action(api.teams.change, {
        teamId,
        password,
        change: { kind: "head", name: "Kofi", email },
      });
    await expectAppError(choose("kofi@acacia.test", "wrong-password"), "INVALID_ARGUMENT");
    await expectAppError(choose("boss@xolace.test"), "CONFLICT");
    await choose("kofi@acacia.test");
    expect((await teamOf(t, teamId))?.headId).toBe(kofi.userId);

    emails = [];
    await choose("esi@acacia.test");
    await settle(t);
    expect(emails[0]).toMatchObject({
      to: "esi@acacia.test",
      subject: "You're the new head of Acacia",
    });
    expect((await teamOf(t, teamId))?.headId).toBe(kofi.userId); // until they join
    // The team's admins neither see that invite nor can touch it.
    expect(JSON.stringify(await head.asUser.query(api.invites.list, {}))).not.toContain("esi@");
    const inviteId = await t.run(
      async (ctx) =>
        (await ctx.db.query("invites").collect()).find((i) => i.email === "esi@acacia.test")!._id
    );
    await expectAppError(head.asUser.mutation(api.invites.renew, { inviteId }), "NOT_FOUND");
    await expectAppError(head.asUser.mutation(api.invites.revoke, { inviteId }), "NOT_FOUND");

    await signUp(t, { email: "esi@acacia.test" });
    const esi = await as(t, "esi@acacia.test");
    expect((await teamOf(t, teamId))?.headId).toBe(esi.userId);
    // The team is already set up, so they only finish their own profile.
    expect(await esi.asUser.query(api.users.me, {})).toMatchObject({
      needsProfile: true,
      team: { status: "active", setupStep: null },
    });
  });
});

describe("pausing and closing", () => {
  const change = (
    boss: Awaited<ReturnType<typeof as>>,
    teamId: Id<"teams">,
    kind: "pause" | "close",
    password = PASSWORD
  ) => boss.asUser.action(api.teams.change, { teamId, password, change: { kind } });

  test("needs the password again", async () => {
    const { t, boss } = await start();
    const { teamId } = await readyTeam(t, boss);
    await expectAppError(change(boss, teamId, "pause", "wrong-password"), "INVALID_ARGUMENT");
    expect((await teamOf(t, teamId))?.status).toBe("active");
  });

  test("a paused team can sign in but not use anything, and is back as it was", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    await head.asUser.mutation(api.invites.create, {
      email: "k@acacia.test",
      role: "member",
      title: "New",
    });
    await change(boss, teamId, "pause");
    await settle(t);
    const told = emails.filter((email) => email.subject.includes("is paused on Cadence"));
    expect(told.map((email) => email.to)).toEqual(["ama@acacia.test"]);
    await signIn(t, { email: "ama@acacia.test" });
    await expectAppError(head.asUser.query(api.tasks.board, {}), "TEAM_NOT_OPEN");
    await expectAppError(signUp(t, { email: "k@acacia.test" }), "NOT_INVITED");
    expect((await head.asUser.query(api.users.me, {}))?.team).toMatchObject({
      status: "paused",
      headName: "Ama B",
    });
    await head.asUser.mutation(api.push.clearPushToken, {}); // logging out still works

    // Paused Wednesday to Friday: none of those days is missed, and Monday is.
    vi.setSystemTime(new Date("2027-03-12T10:00:00Z"));
    await boss.asUser.mutation(api.teams.start, { teamId });
    await head.asUser.query(api.tasks.board, {});
    await t.mutation(internal.dailyLogs.recordMissed, { teamId });
    vi.setSystemTime(new Date("2027-03-16T00:10:00Z"));
    await t.mutation(internal.dailyLogs.recordMissed, { teamId });
    const missed = await t.run((ctx) => ctx.db.query("missedDays").collect());
    expect(missed.filter((m) => m.teamId === teamId).map((m) => m.date)).toEqual(["2027-03-15"]);

    // Its people see who did what; the super admin's name isn't theirs to know.
    const { byCadence } = (await head.asUser.query(api.myTeam.get, {}))!;
    expect(byCadence.map((e) => e.action)).toEqual(["team.started", "team.paused", "team.created"]);
    const feed = await head.asUser.query(api.activity.feed, {
      paginationOpts: { numItems: 50, cursor: null },
    });
    expect(feed.page.find((e) => e.action === "team.paused")?.actor).toBeNull();
  });

  test("the hourly jobs leave a paused team alone", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const featureId = await head.asUser.mutation(api.features.create, {
      title: "F",
      description: "d",
      expectedResult: "r",
      sourceNote: "",
      deadline: "2027-03-10",
    });
    await head.asUser.mutation(api.tasks.create, {
      featureId,
      title: "T",
      description: "",
      kind: "design",
      acceptanceCriteria: ["x"],
      ownerId: head.userId,
      deadline: "2027-03-10",
      priority: "medium",
    });
    await change(boss, teamId, "pause");
    vi.setSystemTime(new Date("2027-03-11T00:10:00Z"));
    expect(await t.mutation(internal.overdue.flag, {})).toBe(0);
    await t.mutation(internal.teams.runForEach, { job: "recordMissed" });
    await settle(t);
    const missed = await t.run((ctx) => ctx.db.query("missedDays").collect());
    expect(missed.filter((m) => m.teamId === teamId)).toEqual([]);
    await boss.asUser.mutation(api.teams.start, { teamId });
    expect(await t.mutation(internal.overdue.flag, {})).toBe(1);
  });

  test("a closing team keeps a copy, can come back for 30 days, then is gone with its accounts", async () => {
    const { t, boss } = await start();
    const { teamId, head } = await readyTeam(t, boss);
    const other = await readyTeam(t, boss, "Volta");
    await head.asUser.mutation(api.dailyLogs.save, {
      date: "2027-03-10",
      done: "Baked <b>bread</b>",
      taskIds: [],
    });
    await head.asUser.mutation(api.talks.create, {
      title: "Monday",
      date: "2027-03-10",
      points: [{ text: "New oven" }],
      again: [],
    });
    const stream = fakeStream();
    await head.asUser.action(api.stream.connect, {});
    const chatId = (await head.asUser.query(api.chats.list, {}))[0].streamId!;
    stream.history.set(chatId, [
      {
        id: "m1",
        type: "regular",
        text: "Rise and <i>shine</i>",
        created_at: Date.now() * 1e6,
        user: { id: head.userId },
      },
      { id: "m2", type: "deleted", text: "Oops", created_at: "2027-03-10T10:00:00Z", user: null },
    ]);
    // Written before chats moved there: still theirs to keep.
    await t.run((ctx) =>
      ctx.db.insert("chatMessages", { teamId, chatId, userId: head.userId, text: "From before" })
    );
    await change(boss, teamId, "close");
    await settle(t);
    expect(emails.at(-1)?.subject).toContain("is closing on Cadence");
    expect(emails.at(-1)?.html).toContain("9 April 2027");
    await expectAppError(head.asUser.query(api.tasks.board, {}), "TEAM_NOT_OPEN");
    const closesAt = (await teamOf(t, teamId))!.closesAt!;
    expect(Math.abs(closesAt - Date.now() - 30 * DAY)).toBeLessThan(1000);

    // The head's copy: only at its own address, and with people's words as words.
    const url = await head.asUser.action(api.teamCopy.make, {});
    const page = await t.fetch(new URL(url).pathname, { method: "GET" });
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("New oven");
    expect(html).toContain("Rise and &lt;i&gt;shine&lt;/i&gt;");
    expect(html).toContain("From before");
    expect(html).not.toContain("Oops");
    expect(html).toContain("Baked &lt;b&gt;bread&lt;/b&gt;");
    expect((await t.fetch("/copy/nope", { method: "GET" })).status).toBe(404);

    await boss.asUser.mutation(api.teams.start, { teamId });
    await head.asUser.query(api.tasks.board, {});
    await change(boss, teamId, "close");

    vi.setSystemTime(Date.now() + 30 * DAY - 60_000);
    expect(await t.mutation(internal.teamErase.closeDue, {})).toBe(0);
    await t.mutation(internal.teamErase.erase, { teamId }); // too early: nothing happens
    expect(await teamOf(t, teamId)).not.toBeNull();

    vi.setSystemTime(Date.now() + 120_000);
    await expectAppError(boss.asUser.mutation(api.teams.start, { teamId }), "INVALID_ARGUMENT");
    expect(await t.mutation(internal.teamErase.closeDue, {})).toBe(1);
    await settle(t);
    expect(await teamOf(t, teamId)).toBeNull();
    const left = await t.run(async (ctx) => {
      const rows = [];
      for (const table of [
        "users",
        "talks",
        "talkPoints",
        "feedback",
        "feedbackPeople",
        "chats",
        "chatPeople",
        "chatSeen",
        "chatMessages",
        "dailyLogs",
        "activity",
        "invites",
      ] as const) {
        rows.push(...(await ctx.db.query(table).collect()).filter((r) => r.teamId === teamId));
      }
      const accounts = await ctx.db.query("authAccounts").collect();
      return [...rows, ...accounts.filter((a) => a.providerAccountId === "ama@acacia.test")];
    });
    expect(left).toEqual([]);
    expect(stream.channels.has(chatId)).toBe(false);
    expect(stream.deletedUsers).toContain(head.userId);
    // Everyone else is untouched, and the email is free again.
    expect(await other.head.asUser.query(api.users.list, {})).toHaveLength(1);
    expect((await teamOf(t, other.teamId))?.status).toBe("active");
    await boss.asUser.mutation(api.teams.create, {
      name: "Again",
      headName: "Ama",
      headEmail: "ama@acacia.test",
    });
  });

  test("closed before it was set up, it comes back still to be set up", async () => {
    const { t, boss } = await start();
    const teamId = await newTeam(t, boss);
    await expectAppError(change(boss, teamId, "pause"), "INVALID_ARGUMENT");
    await change(boss, teamId, "close");
    await boss.asUser.mutation(api.teams.start, { teamId });
    expect((await teamOf(t, teamId))?.status).toBe("setup");
    await signUp(t, { email: "ama@acacia.test" });
  });
});
