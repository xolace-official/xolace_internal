import { expect, test } from "vitest";

import { api, internal } from "../_generated/api";
import { isNewer } from "../lib/versions";
import { createTestConvex, expectAppError, insertUser } from "../test.setup";

const words = { notes: "Chats", runtimeVersion: "1.0.0" };

test("1.10.0 comes after 1.9.4, and what isn't a version is never newer", () => {
  expect(isNewer("1.10.0", "1.9.4")).toBe(true);
  expect(isNewer("2.0.0", "1.99.99")).toBe(true);
  expect(isNewer("1.1.1", "1.1.0")).toBe(true);
  expect(isNewer("1.1.0", "1.1.0")).toBe(false);
  expect(isNewer("1.0.9", "1.1.0")).toBe(false);
  expect(isNewer("x", "1.0.0")).toBe(false);
  expect(isNewer("2.0.0", "?")).toBe(false);
});

test("an older version hears of the newest, signed in or not; the newest hears nothing", async () => {
  const t = createTestConvex();
  expect(await t.query(api.releases.newerThan, { version: "1.0.0" })).toBeNull();
  await t.mutation(internal.releases.announce, {
    version: "1.1.0",
    ...words,
    iosUrl: "https://example.com/ios",
  });
  await t.mutation(internal.releases.announce, { version: "1.1.1", ...words, notes: "A fix" });
  // The link to the build is kept.
  expect(await t.query(api.releases.newerThan, { version: "1.0.0" })).toEqual({
    version: "1.1.1",
    notes: "A fix",
    runtimeVersion: "1.0.0",
    iosUrl: "https://example.com/ios",
    androidUrl: null,
    isRequired: false,
  });
  expect(await t.query(api.releases.newerThan, { version: "1.1.1" })).toBeNull();
  expect(await t.query(api.releases.newerThan, { version: "nonsense" })).toBeNull();
});

test("skipping one everyone must have still counts, until whoever runs Cadence says otherwise", async () => {
  const t = createTestConvex();
  const admin = await insertUser(t, { email: "coo@cadence.test", role: "admin" });
  const owner = await insertUser(t, { email: "owner@cadence.test", role: "admin" });
  await t.run((ctx) => ctx.db.patch("users", owner.userId, { isSuperAdmin: true }));
  const must = async (version: string) =>
    (await t.query(api.releases.newerThan, { version }))?.isRequired;

  await expectAppError(
    owner.asUser.mutation(api.releases.setRequired, { isRequired: true }),
    "NOT_FOUND"
  );
  await t.mutation(internal.releases.announce, { version: "1.1.0", ...words, isRequired: true });
  await t.mutation(internal.releases.announce, { version: "1.1.1", ...words });
  expect([await must("1.0.0"), await must("1.1.0")]).toEqual([true, false]);
  await owner.asUser.mutation(api.releases.setRequired, { isRequired: true });
  expect(await must("1.1.0")).toBe(true);
  await owner.asUser.mutation(api.releases.setRequired, { isRequired: false });
  expect([await must("1.0.0"), await must("1.1.0")]).toEqual([false, false]);
  expect((await owner.asUser.query(api.releases.list, {})).map((r) => r.version)).toEqual([
    "1.1.1",
    "1.1.0",
  ]);

  // Nobody else, a team's admin included.
  await expectAppError(admin.asUser.query(api.releases.list, {}), "FORBIDDEN");
  await expectAppError(
    admin.asUser.mutation(api.releases.setRequired, { isRequired: true }),
    "FORBIDDEN"
  );
  await expectAppError(
    t.mutation(api.releases.setRequired, { isRequired: true }),
    "UNAUTHENTICATED"
  );
});

test("a version that isn't newer, or a link that isn't one, is refused", async () => {
  const t = createTestConvex();
  const announce = (args: object) =>
    t.mutation(internal.releases.announce, { version: "1.2.0", ...words, ...args });
  await expectAppError(announce({ version: "1.2" }), "INVALID_ARGUMENT");
  await expectAppError(announce({ iosUrl: "javascript:alert(1)" }), "INVALID_ARGUMENT");
  await expectAppError(announce({ notes: " " }), "INVALID_ARGUMENT");
  await announce({});
  await expectAppError(announce({}), "INVALID_ARGUMENT");
  expect(await t.query(internal.releases.check, { version: "1.1.9" })).toContain("isn't newer");
  expect(await t.query(internal.releases.check, { version: "1.2.1" })).toBeNull();
});
