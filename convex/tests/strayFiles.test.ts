import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { api, internal } from "../_generated/api";
import { createTestConvex, insertUser } from "../test.setup";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => vi.useRealTimers());

test("an upload nothing used goes after a day; everything in use stays", async () => {
  const t = createTestConvex();
  const { userId, asUser } = await insertUser(t, { email: "ada@cadence.test", role: "admin" });
  const store = () => t.run((ctx) => ctx.storage.store(new Blob(["x"], { type: "image/jpeg" })));
  const left = async () =>
    (await t.run((ctx) => ctx.db.system.query("_storage").collect())).map((file) => file._id);

  const [mine, sent, stray] = [await store(), await store(), await store()];
  await asUser.mutation(api.account.setPicture, { storageId: mine });
  // A photo sent before chats moved to Stream.
  await t.run(async (ctx) => {
    const chatId = await ctx.db.insert("chats", { isTeam: true });
    await ctx.db.insert("chatMessages", { chatId, userId, text: "", photoId: sent });
  });
  const [logoId, copyId, pictureId] = [await store(), await store(), await store()];
  await t.run(async (ctx) => {
    await ctx.db.insert("teams", { name: "A", status: "active", logoId });
    await ctx.db.insert("teams", { name: "B", status: "active", copyId });
    await ctx.db.insert("chats", { isTeam: false, pictureId });
  });
  expect(await t.mutation(internal.strayFiles.clear, {})).toBe(0); // it may still be used

  vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
  const fresh = await store();
  expect(await t.mutation(internal.strayFiles.clear, {})).toBe(1);
  const files = await left();
  expect(files).toHaveLength(6);
  expect(files).not.toContain(stray);
  expect(files).toEqual(expect.arrayContaining([mine, sent, fresh]));
});
