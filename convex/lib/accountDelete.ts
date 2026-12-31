import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { revokeUserSessions } from "./accounts";

/** More than the chats anyone can be in (`CHAT_LIMITS.groups`, and their team's). */
const BATCH = 200;
/** What the team sees in place of someone whose account was deleted, on the work they left. */
export const DELETED_NAME = "Former teammate";

/** Everything only this person had: how they sign in, their codes, bookmarks, places in chats and picture. */
export async function eraseOwnThings(ctx: MutationCtx, user: Doc<"users">): Promise<void> {
  const { db } = ctx;
  await revokeUserSessions(ctx, user._id);
  const accounts = await db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q) => q.eq("userId", user._id))
    .take(BATCH);
  for (const row of accounts) await db.delete("authAccounts", row._id);
  for (const table of [
    "passwordResets",
    "emailConfirmations",
    "activitySeen",
    "chatPeople",
    "chatSeen",
  ] as const) {
    const rows = await db
      .query(table)
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(BATCH);
    for (const row of rows) await db.delete(table, row._id);
  }
  const sends = await db
    .query("emailSends")
    .withIndex("by_userId_and_kind", (q) => q.eq("userId", user._id))
    .take(BATCH);
  for (const row of sends) await db.delete("emailSends", row._id);
  if (user.pictureId !== undefined) await ctx.storage.delete(user.pictureId);
}
