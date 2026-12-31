import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { isFileInUse } from "./lib/files";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Daily (crons.ts): deletes uploads nothing ever used, such as a photo whose message was then refused,
 * or a picture chosen as the connection dropped. A file has a day to be used first.
 */
export const clear = internalMutation({
  args: { cursor: v.optional(v.string()) },
  returns: v.number(),
  handler: async (ctx, { cursor }) => {
    const before = Date.now() - DAY_MS;
    const { page, isDone, continueCursor } = await ctx.db.system
      .query("_storage")
      .order("asc")
      .paginate({ numItems: 100, cursor: cursor ?? null });
    let cleared = 0;
    for (const { _id, _creationTime } of page) {
      if (_creationTime >= before || (await isFileInUse(ctx, _id))) continue;
      await ctx.storage.delete(_id);
      cleared++;
    }
    // Oldest first: once one is too new, so is every one after it.
    if (!isDone && !page.some((file) => file._creationTime >= before)) {
      await ctx.scheduler.runAfter(0, internal.strayFiles.clear, { cursor: continueCursor });
    }
    return cleared;
  },
});
