import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { inviteEmail } from "../lib/emailTemplates";
import {
  createTestConvex,
  expectAppError,
  insertUser,
  inviteCodeFor,
  setupAuthEnv,
  signIn,
  signUp,
  type TestConvex,
} from "../test.setup";

type Sent = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
let sent: Sent[] = [];

/** Resend answers `status`; what it was asked to send is kept in `sent`. */
function resendAnswers(status: number) {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
    });
    return new Response("{}", { status });
  });
}

beforeAll(setupAuthEnv);
beforeEach(() => {
  sent = [];
  vi.useFakeTimers();
  process.env.RESEND_API_KEY = "test-key";
  process.env.RESEND_FROM_EMAIL = "hello@cadence.test";
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.RESEND_API_KEY;
  delete process.env.RESEND_FROM_EMAIL;
});

const deliver = (t: TestConvex) => t.finishAllScheduledFunctions(vi.runAllTimers);
const inviteOf = (t: TestConvex, id: Id<"invites">) => t.run((ctx) => ctx.db.get("invites", id));

async function person(t: TestConvex, email: string) {
  const users = await t.run((ctx) => ctx.db.query("users").collect());
  const user = users.find((u) => u.email === email);
  if (user === undefined) throw new Error(`no ${email}`);
  return user;
}

async function invited(t: TestConvex) {
  const admin = await insertUser(t, { email: "ada@cadence.test", role: "admin" });
  const inviteId = await admin.asUser.mutation(api.invites.create, {
    email: "Kojo+1@cadence.test",
    role: "member",
    title: "CTO",
  });
  return { admin, inviteId };
}

describe("invites by email", () => {
  test("a new invite is emailed from Cadence, with its code and a link that joins", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { inviteId } = await invited(t);
    expect((await inviteOf(t, inviteId))?.emailStatus).toBe("sending");
    // The scheduled job is kept by Convex, so the code isn't in it.
    const code = (await inviteCodeFor(t, "kojo+1@cadence.test")) ?? "";
    const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(JSON.stringify(jobs)).not.toContain(code);

    await deliver(t);
    expect((await inviteOf(t, inviteId))?.emailStatus).toBe("sent");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      url: "https://api.resend.com/emails",
      headers: { Authorization: "Bearer test-key" },
      body: {
        from: "Cadence <hello@cadence.test>",
        to: ["kojo+1@cadence.test"],
        subject: "You're invited to Cadence",
      },
    });
    const text = String(sent[0]?.body.text);
    const link = new URL(/https:\S+/.exec(text)?.[0] ?? "");
    expect(link.origin + link.pathname).toBe("https://cadence-test.convex.site/join");
    // After the "#": never sent to a server.
    expect(link.search).toBe("");
    const given = new URLSearchParams(link.hash.slice(1));
    expect(given.get("email")).toBe("kojo+1@cadence.test");
    vi.useRealTimers();
    const proof = given.get("proof") ?? "";
    expect(proof).toHaveLength(16);
    // Admins can read invites, so only the proof's hash is there.
    expect(JSON.stringify(await inviteOf(t, inviteId))).not.toContain(proof);
    await signUp(t, {
      email: "kojo+1@cadence.test",
      inviteCode: given.get("code") ?? "",
      inviteProof: proof,
    });
    expect((await inviteOf(t, inviteId))?.usedAt).toEqual(expect.any(Number));
    // They came from the email, so the address is theirs and nothing more is sent.
    expect((await person(t, "kojo+1@cadence.test")).emailVerificationTime).toBeDefined();
    expect(sent).toHaveLength(1);
  });

  test("a new code is emailed too; a cancelled invite's email never goes", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { admin, inviteId } = await invited(t);
    await deliver(t);
    vi.advanceTimersByTime(1000);
    await admin.asUser.mutation(api.invites.renew, { inviteId });
    await deliver(t);
    const code = (await inviteOf(t, inviteId))?.code ?? "none";
    expect(sent).toHaveLength(2);
    expect(String(sent[1]?.body.text)).toContain(code);
    expect(sent[0]?.headers["Idempotency-Key"]).not.toBe(sent[1]?.headers["Idempotency-Key"]);

    await admin.asUser.mutation(api.invites.renew, { inviteId });
    await admin.asUser.mutation(api.invites.revoke, { inviteId });
    await deliver(t);
    expect(sent).toHaveLength(2);
  });

  test("when Resend refuses, the invite says so and its code still works", async () => {
    resendAnswers(403);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = createTestConvex();
    const { inviteId } = await invited(t);
    await deliver(t);
    expect((await inviteOf(t, inviteId))?.emailStatus).toBe("failed");
    expect(logged).toHaveBeenCalledOnce();
    expect(await inviteCodeFor(t, "kojo+1@cadence.test")).toEqual(expect.any(String));
  });

  test("an old code's email can't change what a newer one says", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { inviteId } = await invited(t);
    await t.mutation(internal.emails.setInviteEmailStatus, {
      inviteId,
      code: "OLDCODE1",
      status: "failed",
    });
    expect((await inviteOf(t, inviteId))?.emailStatus).toBe("sending");
    await deliver(t);
  });

  test("without the settings nothing is sent, and the admin shares the code", async () => {
    delete process.env.RESEND_API_KEY;
    resendAnswers(200);
    const t = createTestConvex();
    const { inviteId } = await invited(t);
    await deliver(t);
    expect(sent).toHaveLength(0);
    expect((await inviteOf(t, inviteId))?.emailStatus).toBeUndefined();
  });

  test("a name or title can't add its own HTML", () => {
    const { html } = inviteEmail({
      email: "a@cadence.test",
      title: '<img src="x">',
      code: "ABCDEFGH",
      proof: "PROOF",
      until: "Friday",
      invitedBy: "<b>Ada</b>",
      siteUrl: "https://cadence-test.convex.site",
    });
    expect(html).not.toMatch(/<img src="x"|<b>/);
    expect(html).toContain("&lt;b&gt;Ada");
  });

  test("the buttons' pages and pictures open for anyone", async () => {
    const t = createTestConvex();
    for (const path of ["/join", "/confirm", "/reset"]) {
      const response = await t.fetch(path, { method: "GET" });
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toContain("text/html");
      expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(await response.text()).toContain("Open Cadence");
    }
    for (const name of ["invite", "confirm", "reset", "changed"]) {
      const picture = await t.fetch(`/email/${name}.png`, { method: "GET" });
      expect(picture.headers.get("Content-Type")).toBe("image/png");
      const bytes = new Uint8Array(await picture.arrayBuffer());
      expect([...bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]); // "PNG"
    }
    expect((await t.fetch("/email/secret.png", { method: "GET" })).status).toBe(404);
  });
});

/** The code in the newest email. */
const codeIn = (email: Sent | undefined) =>
  /\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/.exec(String(email?.body.text))?.[0] ?? "";
const subjects = () => sent.map((email) => email.body.subject);

/** Someone who joined by typing the code an admin gave them. */
async function joinedByHand(t: TestConvex) {
  const { admin } = await invited(t);
  await deliver(t);
  vi.useRealTimers();
  await signUp(t, { email: "kojo+1@cadence.test" });
  vi.useFakeTimers();
  await deliver(t);
  const user = await person(t, "kojo+1@cadence.test");
  return { admin, user, kojo: t.withIdentity({ subject: `${user._id}|session` }) };
}

describe("confirm your email", () => {
  test("someone who typed the code is asked to confirm, and the emailed code does it", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { kojo } = await joinedByHand(t);
    expect(subjects()).toEqual(["You're invited to Cadence", "Confirm your email"]);
    expect((await kojo.query(api.users.me, {}))?.needsEmailConfirm).toBe(true);
    expect(await kojo.mutation(api.account.confirmEmail, { code: "WRONG234" })).toBe(false);
    expect(await kojo.mutation(api.account.confirmEmail, { code: codeIn(sent[1]) })).toBe(true);
    expect((await kojo.query(api.users.me, {}))?.needsEmailConfirm).toBe(false);
    await expect(t.mutation(api.account.confirmEmail, { code: "x" })).rejects.toThrow();
    await expect(t.mutation(api.account.sendConfirmEmail, {})).rejects.toThrow();
  });

  test("five wrong tries end a code, and so does a day; a new one works", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { kojo } = await joinedByHand(t);
    for (let i = 0; i < 5; i++) await kojo.mutation(api.account.confirmEmail, { code: "WRONG234" });
    expect(await kojo.mutation(api.account.confirmEmail, { code: codeIn(sent[1]) })).toBe(false);

    expect(await kojo.mutation(api.account.sendConfirmEmail, {})).toBe("just_sent");
    vi.advanceTimersByTime(61_000);
    await kojo.mutation(api.account.sendConfirmEmail, {});
    await deliver(t);
    vi.advanceTimersByTime(25 * 60 * 60 * 1000);
    expect(await kojo.mutation(api.account.confirmEmail, { code: codeIn(sent[2]) })).toBe(false);
    await kojo.mutation(api.account.sendConfirmEmail, {});
    await deliver(t);
    expect(await kojo.mutation(api.account.confirmEmail, { code: codeIn(sent[3]) })).toBe(true);
  });

  test("at most five emails a day", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { kojo } = await joinedByHand(t);
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(61_000);
      await kojo.mutation(api.account.sendConfirmEmail, {});
    }
    vi.advanceTimersByTime(61_000);
    await expectAppError(kojo.mutation(api.account.sendConfirmEmail, {}), "INVALID_ARGUMENT");
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    await kojo.mutation(api.account.sendConfirmEmail, {});
    await deliver(t);
  });
});

describe("reset your password by email", () => {
  const email = "kojo+1@cadence.test";

  test("only a confirmed address gets one, and the answer never says which", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { user, kojo } = await joinedByHand(t);
    expect(await t.mutation(api.passwords.requestReset, { email })).toBe(true);
    expect(await t.mutation(api.passwords.requestReset, { email: "no@cadence.test" })).toBe(true);
    await deliver(t);
    expect(sent).toHaveLength(2);

    await kojo.mutation(api.account.confirmEmail, { code: codeIn(sent[1]) });
    expect(await t.mutation(api.passwords.requestReset, { email: ` ${email} ` })).toBe(true);
    // Asking again straight away answers the same and sends nothing more.
    expect(await t.mutation(api.passwords.requestReset, { email })).toBe(true);
    await deliver(t);
    expect(sent).toHaveLength(3);
    expect(sent[2]?.body.subject).toBe("Reset your password");

    vi.useRealTimers();
    const newPassword = "a-brand-new-one";
    await t.action(api.passwords.resetWithCode, { email, code: codeIn(sent[2]), newPassword });
    await signIn(t, { email, password: newPassword });
    vi.useFakeTimers();
    await deliver(t);
    expect(sent[3]?.body.subject).toBe("Your password was changed");
    expect(JSON.stringify(sent[3])).not.toContain(newPassword);

    vi.advanceTimersByTime(61_000);
    await t.run((ctx) => ctx.db.patch("users", user._id, { isActive: false }));
    expect(await t.mutation(api.passwords.requestReset, { email })).toBe(true);
    await deliver(t);
    expect(sent).toHaveLength(4);
  });

  test("asking for an email doesn't cancel an admin's code; using one ends the other", async () => {
    resendAnswers(200);
    const t = createTestConvex();
    const { admin, user, kojo } = await joinedByHand(t);
    await kojo.mutation(api.account.confirmEmail, { code: codeIn(sent[1]) });
    const issued = await admin.asUser.mutation(api.passwords.issueResetCode, { userId: user._id });
    await t.mutation(api.passwords.requestReset, { email });
    await deliver(t);
    vi.useRealTimers();
    const newPassword = "a-brand-new-one";
    await t.action(api.passwords.resetWithCode, { email, code: issued.code, newPassword });
    await expectAppError(
      t.action(api.passwords.resetWithCode, { email, code: codeIn(sent[2]), newPassword }),
      "INVALID_ARGUMENT"
    );
  });

  test("with email off it says so, so the screen can send them to an admin", async () => {
    delete process.env.RESEND_FROM_EMAIL;
    const t = createTestConvex();
    expect(await t.mutation(api.passwords.requestReset, { email })).toBe(false);
  });
});
