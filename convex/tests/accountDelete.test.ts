import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import { addWorkingDays } from "../lib/dates";
import {
  createTestConvex,
  expectAppError,
  seededTeamId,
  setupAuthEnv,
  signIn,
  signUp,
  type TestConvex,
} from "../test.setup";

beforeAll(setupAuthEnv);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout"] });
  vi.setSystemTime(new Date("2027-01-04T10:00:00Z")); // a Monday
});
afterEach(() => vi.useRealTimers());

const PASSWORD = "correct-horse-battery";
const ADA = "ada@cadence.test";

/** Two admins and Ada, a member; `as` is someone signed in with a real session. */
async function team(t: TestConvex) {
  await t.mutation(internal.seed.run, {
    invites: [
      { email: "coo@cadence.test", title: "COO", role: "admin" },
      { email: ADA, title: "CTO", role: "member" },
    ],
  });
  await signUp(t, { email: "coo@cadence.test", name: "Kofi" });
  await signUp(t, { email: ADA, name: "Ada" });
  return { coo: await as(t, "coo@cadence.test"), ada: await as(t, ADA) };
}

async function as(t: TestConvex, email: string) {
  const { userId, sessionId } = await t.run(async (ctx) => {
    const user = (await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .unique())!;
    const session = (await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .first())!;
    return { userId: user._id, sessionId: session._id };
  });
  return { userId, client: t.withIdentity({ subject: `${userId}|${sessionId}` }) };
}

async function signUpMore(
  t: TestConvex,
  admin: Awaited<ReturnType<typeof as>>["client"],
  email: string,
  name: string
) {
  await admin.mutation(api.invites.create, { email, title: "COO", role: "member" });
  await signUp(t, { email, name });
}

test("working days skip weekends", () => {
  const monday = Date.parse("2027-01-04T10:00:00Z");
  expect(new Date(addWorkingDays(monday, 14)).toISOString()).toBe("2027-01-22T23:59:59.999Z");
  const saturday = Date.parse("2027-01-09T10:00:00Z");
  expect(new Date(addWorkingDays(saturday, 1)).toISOString()).toBe("2027-01-11T23:59:59.999Z");
});

describe("deleting your account", () => {
  test("needs the right password", async () => {
    const t = createTestConvex();
    const { ada } = await team(t);
    await expect(
      ada.client.action(api.accountDelete.start, { password: "not-the-password" })
    ).rejects.toThrow();
    expect((await ada.client.query(api.users.me, {}))?.isActive).toBe(true);
    await expect(t.action(api.accountDelete.start, { password: PASSWORD })).rejects.toThrow();
  });

  test("switches it off at once, and signing in again can keep it", async () => {
    const t = createTestConvex();
    const { ada, coo } = await team(t);
    await signIn(t, { email: ADA }); // another phone
    const deletesAt = await (
      await as(t, ADA)
    ).client.action(api.accountDelete.start, { password: PASSWORD });
    expect(new Date(deletesAt).toISOString()).toBe("2027-01-22T23:59:59.999Z");
    const sessions = await t.run((ctx) =>
      ctx.db
        .query("authSessions")
        .withIndex("userId", (q) => q.eq("userId", ada.userId))
        .collect()
    );
    expect(sessions).toHaveLength(1); // only the phone it was done on

    await expectAppError(ada.client.query(api.users.list, {}), "ACCOUNT_INACTIVE");
    // An admin can't bring them back; they can.
    await expectAppError(
      coo.client.mutation(api.users.setActive, { userId: ada.userId, isActive: true }),
      "INVALID_ARGUMENT"
    );
    expect((await signIn(t, { email: ADA })).tokens).toBeTruthy();
    await ada.client.mutation(api.accountDelete.cancel, {});
    expect(await ada.client.query(api.users.me, {})).toMatchObject({
      isActive: true,
      deletesAt: null,
      name: "Ada",
    });
    await t.mutation(internal.accountDelete.eraseDue, {});
    expect((await ada.client.query(api.users.me, {}))?.name).toBe("Ada");
  });

  test("whatever else named them goes too: a rule, a group, an old invite", async () => {
    const t = createTestConvex();
    const { ada, coo } = await team(t);
    const teamId = await seededTeamId(t);
    await coo.client.mutation(api.settings.set, {
      key: "adminTaskReviewer",
      value: { email: ADA, userId: ada.userId },
    });
    await signUpMore(t, coo.client, "esi@cadence.test", "Esi");
    const esi = await as(t, "esi@cadence.test");
    const chatId = await coo.client.mutation(api.chats.make, {
      name: "Launch",
      people: [esi.userId],
    });
    await coo.client.mutation(api.chats.addPeople, { chatId, people: [ada.userId] });
    await coo.client.mutation(api.chats.removePerson, { chatId, userId: ada.userId });
    await t.run(async (ctx) => {
      await ctx.db.insert("activity", {
        teamId,
        entityType: "invite",
        entityId: "one revoked long ago",
        action: "invite.revoked",
        before: { email: ADA, role: "member", title: "CTO" },
        timestamp: Date.now(),
      });
    });
    await ada.client.action(api.accountDelete.start, { password: PASSWORD });
    vi.setSystemTime(new Date("2027-01-23T00:00:00Z"));
    expect(await t.mutation(internal.accountDelete.eraseDue, {})).toBe(1);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const { log, rule } = await t.run(async (ctx) => ({
      log: JSON.stringify(await ctx.db.query("activity").collect()),
      rule: (await ctx.db.query("settings").collect()).find((s) => s.key === "adminTaskReviewer"),
    }));
    expect(log).not.toContain(ADA);
    expect(log).not.toContain('"Ada"');
    expect(log).toContain('"Esi"'); // nobody else's
    expect(rule?.value).toBeNull();
  });

  test("once the time is up everything about them goes, and the email can be invited again", async () => {
    const t = createTestConvex();
    const { ada, coo } = await team(t);
    await ada.client.mutation(api.account.update, { about: "I like tea" });
    await ada.client.action(api.accountDelete.start, { password: PASSWORD });
    expect(await t.mutation(internal.accountDelete.eraseDue, {})).toBe(0);

    vi.setSystemTime(new Date("2027-01-23T00:00:00Z"));
    await expect(signIn(t, { email: ADA })).rejects.toThrow();
    await expectAppError(ada.client.mutation(api.accountDelete.cancel, {}), "INVALID_ARGUMENT");
    expect(await t.mutation(internal.accountDelete.eraseDue, {})).toBe(1);
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const left = await t.run(async (ctx) => ({
      user: await ctx.db.get("users", ada.userId),
      accounts: await ctx.db.query("authAccounts").collect(),
      everything: JSON.stringify([
        await ctx.db.query("users").collect(),
        await ctx.db.query("activity").collect(),
        await ctx.db.query("invites").collect(),
        await ctx.db.query("authAccounts").collect(),
      ]),
    }));
    expect(left.user).toMatchObject({ name: "Former teammate", email: "", isActive: false });
    expect(left.accounts).toHaveLength(1);
    expect(left.everything).not.toContain(ADA);
    expect(left.everything).not.toContain('"Ada"');
    expect(left.everything).not.toContain("I like tea");
    expect((await coo.client.query(api.users.list, {})).map((p) => [p.name, p.isDeleted])).toEqual([
      ["Former teammate", true],
      ["Kofi", false],
    ]);
    await coo.client.mutation(api.invites.create, { email: ADA, title: "CTO", role: "member" });
    expect((await signUp(t, { email: ADA, name: "Ada" })).tokens).toBeTruthy();
  });

  test("the only admin, a head, and the only one running Cadence are refused", async () => {
    const t = createTestConvex();
    const { ada, coo } = await team(t);
    const start = () => coo.client.action(api.accountDelete.start, { password: PASSWORD });
    await expectAppError(start(), "INVALID_ARGUMENT");
    await t.run((ctx) => ctx.db.patch("users", ada.userId, { role: "admin" }));
    const teamId = await seededTeamId(t);
    await t.run((ctx) => ctx.db.patch("teams", teamId, { headId: coo.userId }));
    await expectAppError(start(), "INVALID_ARGUMENT");
    await t.run((ctx) =>
      ctx.db.patch("users", ada.userId, { teamId: undefined, isSuperAdmin: true })
    );
    await expectAppError(
      ada.client.action(api.accountDelete.start, { password: PASSWORD }),
      "INVALID_ARGUMENT"
    );
  });
});

describe("accounts kept on a phone (src/lib/accounts.ts)", () => {
  test("a refresh token gives new tokens, and null once signed out", async () => {
    const t = createTestConvex();
    await team(t);
    const { tokens } = await signIn(t, { email: ADA });
    const renewed = await t.action(api.auth.signIn, { refreshToken: tokens!.refreshToken });
    expect(renewed.tokens?.refreshToken).toBeTruthy();
    const ada = await as(t, ADA);
    await ada.client.action(api.auth.signOut, {});
    expect(
      (await t.action(api.auth.signIn, { refreshToken: renewed.tokens!.refreshToken })).tokens
    ).toBeNull();
  });
});
