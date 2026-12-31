import { beforeAll, describe, expect, test } from "vitest";

import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { PROFILE_LIMITS } from "../lib/constants";
import {
  createTestConvex,
  expectAppError,
  givePicture,
  insertUser,
  setupAuthEnv,
  signIn,
  signUp,
  type TestConvex,
} from "../test.setup";

beforeAll(setupAuthEnv);

const store = (t: TestConvex, type = "image/jpeg") =>
  t.run(async (ctx) => await ctx.storage.store(new Blob(["a picture"], { type })));

describe("your own details", () => {
  test("name, title and the line about you change; the email and role can't", async () => {
    const t = createTestConvex();
    const { userId, asUser } = await insertUser(t, { email: "ada@cadence.test", role: "member" });
    await asUser.mutation(api.account.update, { name: "  Ada   Mensah ", about: "I plan" });
    expect(await asUser.query(api.users.me, {})).toMatchObject({
      name: "Ada Mensah",
      title: "CTO",
      about: "I plan",
      email: "ada@cadence.test",
      role: "member",
    });
    await expectAppError(asUser.mutation(api.account.update, { name: "  " }), "INVALID_ARGUMENT");
    await expectAppError(
      asUser.mutation(api.account.update, { about: "x".repeat(PROFILE_LIMITS.about + 1) }),
      "INVALID_ARGUMENT"
    );
    // Saving the same thing again changes nothing, so the record has the one entry.
    await asUser.mutation(api.account.update, { name: "Ada Mensah" });
    const entries = await t.run((ctx) => ctx.db.query("activity").collect());
    expect(entries.map((e) => [e.action, e.entityId, e.after])).toEqual([
      ["user.profile_changed", userId, { name: "Ada Mensah", about: "I plan" }],
    ]);
  });

  test("signed out or deactivated, nothing here works", async () => {
    const t = createTestConvex();
    const gone = await insertUser(t, { email: "x@cadence.test", role: "admin", isActive: false });
    const storageId = await store(t);
    for (const who of [t, gone.asUser]) {
      await expect(who.mutation(api.account.update, { name: "New" })).rejects.toThrow();
      await expect(who.mutation(api.account.pictureUploadUrl, {})).rejects.toThrow();
      await expect(who.mutation(api.account.setPicture, { storageId })).rejects.toThrow();
      await expect(who.mutation(api.account.removePicture, {})).rejects.toThrow();
      await expect(
        who.mutation(api.account.setPush, { kind: "tasks", isOn: false })
      ).rejects.toThrow();
      await expect(who.query(api.account.myData, {})).rejects.toThrow();
      await expect(
        who.mutation(api.account.reportProblem, { text: "x", version: "1", phone: "ios" })
      ).rejects.toThrow();
      await expect(who.action(api.passwords.signOutElsewhere, {})).rejects.toThrow();
      await expect(
        who.action(api.passwords.change, { current: "a", next: "long-enough" })
      ).rejects.toThrow();
    }
  });
});

describe("finish your profile", () => {
  test("shows once after joining, needs a picture, and saves what they wrote", async () => {
    const t = createTestConvex();
    const admin = await insertUser(t, { email: "coo@cadence.test", role: "admin" });
    // People who were here before the page existed never see it.
    expect(await admin.asUser.query(api.users.me, {})).toMatchObject({ needsProfile: false });

    const join = async (email: string) => {
      await admin.asUser.mutation(api.invites.create, { email, role: "member", title: "CTO" });
      await signUp(t, { email });
      const user = await t.run(async (ctx) =>
        (await ctx.db.query("users").collect()).find((u) => u.email === email)
      );
      if (user === undefined) throw new Error("didn't join");
      return { userId: user._id, who: t.withIdentity({ subject: `${user._id}|session` }) };
    };

    const { userId: adaId, who: ada } = await join("ada@cadence.test");
    expect(await ada.query(api.users.me, {})).toMatchObject({ needsProfile: true, title: "CTO" });
    // No picture: the page stays, and nothing they wrote is saved.
    await expectAppError(
      ada.mutation(api.account.finishProfile, { title: "Head of tech" }),
      "INVALID_ARGUMENT"
    );
    expect(await ada.query(api.users.me, {})).toMatchObject({ needsProfile: true, title: "CTO" });
    await givePicture(t, adaId);
    // So does a mistake.
    await expectAppError(
      ada.mutation(api.account.finishProfile, { about: "x".repeat(PROFILE_LIMITS.about + 1) }),
      "INVALID_ARGUMENT"
    );
    expect((await ada.query(api.users.me, {}))?.needsProfile).toBe(true);
    await ada.mutation(api.account.finishProfile, { title: "Head of tech", about: "I build it" });
    expect(await ada.query(api.users.me, {})).toMatchObject({
      needsProfile: false,
      title: "Head of tech",
      about: "I build it",
    });

    const { userId: kojoId, who: kojo } = await join("kojo@cadence.test");
    await givePicture(t, kojoId);
    await kojo.mutation(api.account.finishProfile, {});
    expect(await kojo.query(api.users.me, {})).toMatchObject({ needsProfile: false, title: "CTO" });
    const changes = await t.run(async (ctx) => ctx.db.query("activity").collect());
    expect(changes.filter((entry) => entry.action === "user.profile_changed")).toHaveLength(1);
    await expect(t.mutation(api.account.finishProfile, {})).rejects.toThrow();
  });
});

describe("your picture", () => {
  test("everyone sees it; a new one replaces the old file; removing it brings initials back", async () => {
    const t = createTestConvex();
    const ada = await insertUser(t, { email: "ada@cadence.test", role: "member" });
    const kojo = await insertUser(t, { email: "kojo@cadence.test", role: "member" });
    const first = await store(t);
    await ada.asUser.mutation(api.account.setPicture, { storageId: first });
    const seen = async () =>
      (await kojo.asUser.query(api.users.list, {})).find((u) => u._id === ada.userId)?.picture;
    expect(await seen()).toEqual(expect.any(String));

    // Nobody can take over someone else's file (changing theirs would delete it).
    await expectAppError(
      kojo.asUser.mutation(api.account.setPicture, { storageId: first }),
      "INVALID_ARGUMENT"
    );

    const second = await store(t, "image/png");
    await ada.asUser.mutation(api.account.setPicture, { storageId: second });
    const files = () => t.run(async (ctx) => await ctx.db.system.query("_storage").collect());
    expect((await files()).map((f) => f._id)).toEqual([second]);
    await ada.asUser.mutation(api.account.removePicture, {});
    expect(await seen()).toBeNull();
    expect(await files()).toHaveLength(0);
  });

  test("only photos", async () => {
    const t = createTestConvex();
    const { asUser } = await insertUser(t, { email: "ada@cadence.test", role: "member" });
    for (const type of ["text/html", "image/svg+xml"]) {
      await expectAppError(
        asUser.mutation(api.account.setPicture, { storageId: await store(t, type) }),
        "INVALID_ARGUMENT"
      );
    }
  });
});

test("a kind of notification turned off isn't sent; the others still are", async () => {
  const t = createTestConvex();
  const admin = await insertUser(t, { email: "coo@cadence.test", role: "admin" });
  const member = await insertUser(t, { email: "cto@cadence.test", role: "member" });
  await admin.asUser.mutation(api.push.savePushToken, { token: "ExponentPushToken[admin]" });
  const queued = async () =>
    (await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).flatMap(
      (job) => (job.args[0] as { messages?: { title: string }[] }).messages ?? []
    );
  const report = () =>
    member.asUser.mutation(api.feedback.send, {
      kind: "problem",
      text: "The list is empty",
      to: [admin.userId],
      together: false,
      version: "1.0.0",
      phone: "ios",
    });

  await admin.asUser.mutation(api.account.setPush, { kind: "to_check", isOn: false });
  expect((await admin.asUser.query(api.users.me, {}))?.mutedPushes).toEqual(["to_check"]);
  await report();
  expect(await queued()).toHaveLength(0);

  await admin.asUser.mutation(api.account.setPush, { kind: "to_check", isOn: true });
  await admin.asUser.mutation(api.account.setPush, { kind: "talks", isOn: false });
  await report();
  expect((await queued()).map((m) => m.title)).toHaveLength(1);
  // A report from an older build goes to whoever runs Cadence, with the rest of the feedback.
  await member.asUser.mutation(api.account.reportProblem, {
    text: "Old",
    version: "1",
    phone: "ios",
  });
  const kept = await t.run((ctx) => ctx.db.query("feedback").collect());
  expect(kept.map((row) => [row.text, row.forUserIds])).toEqual([
    ["The list is empty", [admin.userId]],
    ["The list is empty", [admin.userId]],
    ["Old", undefined],
  ]);
  await expectAppError(
    member.asUser.mutation(api.account.reportProblem, { text: " ", version: "1", phone: "ios" }),
    "INVALID_ARGUMENT"
  );
});

test("a copy of your data holds yours, not anyone else's", async () => {
  const t = createTestConvex();
  const ada = await insertUser(t, { email: "ada@cadence.test", role: "member" });
  const kojo = await insertUser(t, { email: "kojo@cadence.test", role: "member" });
  await t.run(async (ctx) => {
    for (const [userId, done] of [
      [ada.userId, "Ada's day"],
      [kojo.userId, "Kojo's day"],
    ] as const) {
      await ctx.db.insert("dailyLogs", {
        userId,
        date: "2026-12-01",
        isWeekend: false,
        done,
        taskIds: [],
      });
    }
  });
  const data = await ada.asUser.query(api.account.myData, {});
  expect(data.email).toBe("ada@cadence.test");
  expect(data.logs.map((log) => log.done)).toEqual(["Ada's day"]);
});

describe("your password, signed in", () => {
  /** Someone signed up and signed in twice: this phone (its session) and another. */
  async function twoPhones() {
    const t = createTestConvex();
    await t.mutation(internal.seed.run, {
      invites: [{ email: "coo@cadence.test", title: "COO", role: "admin" }],
    });
    await signUp(t, { email: "coo@cadence.test" });
    await signIn(t, { email: "coo@cadence.test" });
    const sessions = () => t.run((ctx) => ctx.db.query("authSessions").collect());
    const [mine] = await sessions();
    const userId: Id<"users"> = mine.userId;
    return { t, sessions, mine, me: t.withIdentity({ subject: `${userId}|${mine._id}` }) };
  }

  test("needs the current one; then signs out the other phones, not this one", async () => {
    const { t, sessions, mine, me } = await twoPhones();
    const wrong = await expectAppError(
      me.action(api.passwords.change, { current: "not-it", next: "a-brand-new-one" }),
      "INVALID_ARGUMENT"
    );
    expect(wrong?.message).toBe("That isn't your current password.");
    await expectAppError(
      me.action(api.passwords.change, { current: "correct-horse-battery", next: "short" }),
      "INVALID_ARGUMENT"
    );
    expect(await sessions()).toHaveLength(2);

    await me.action(api.passwords.change, {
      current: "correct-horse-battery",
      next: "a-brand-new-one",
    });
    expect((await sessions()).map((s) => s._id)).toEqual([mine._id]);
    await expect(signIn(t, { email: "coo@cadence.test" })).rejects.toThrow();
    const again = await signIn(t, { email: "coo@cadence.test", password: "a-brand-new-one" });
    expect(again.tokens).toBeTruthy();
    const entries = await t.run((ctx) => ctx.db.query("activity").collect());
    expect(entries.some((e) => e.action === "user.password_changed")).toBe(true);
    expect(JSON.stringify(entries)).not.toContain("a-brand-new-one");
  });

  test("signing out elsewhere keeps this phone signed in", async () => {
    const { sessions, mine, me } = await twoPhones();
    await me.action(api.passwords.signOutElsewhere, {});
    expect((await sessions()).map((s) => s._id)).toEqual([mine._id]);
  });
});
