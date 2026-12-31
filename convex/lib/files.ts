import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { PICTURE_LIMITS } from "./constants";
import { appError } from "./errors";

/**
 * Refuses an uploaded file that can't be a picture, a logo or a photo in a chat: missing, not a photo, too big, or
 * already someone's. One file, one owner: otherwise changing one would delete another's.
 */
export async function checkPicture(ctx: QueryCtx, storageId: Id<"_storage">): Promise<void> {
  const file = await ctx.db.system.get("_storage", storageId);
  if (file === null) throw appError("NOT_FOUND", "That picture didn't arrive. Try again.");
  if (!PICTURE_LIMITS.types.some((type) => type === file.contentType)) {
    throw appError("INVALID_ARGUMENT", "Choose a photo: JPEG, PNG or WebP.");
  }
  if (file.size > PICTURE_LIMITS.bytes) {
    throw appError("INVALID_ARGUMENT", "That picture is too big. Choose a smaller one.");
  }
  const person = await ctx.db
    .query("users")
    .withIndex("by_pictureId", (q) => q.eq("pictureId", storageId))
    .first();
  const team = await ctx.db
    .query("teams")
    .withIndex("by_logoId", (q) => q.eq("logoId", storageId))
    .first();
  const chat = await ctx.db
    .query("chats")
    .withIndex("by_pictureId", (q) => q.eq("pictureId", storageId))
    .first();
  const message = await ctx.db
    .query("chatMessages")
    .withIndex("by_photoId", (q) => q.eq("photoId", storageId))
    .first();
  if (person !== null || team !== null || chat !== null || message !== null) {
    throw appError("INVALID_ARGUMENT", "That picture is already in use.");
  }
}
