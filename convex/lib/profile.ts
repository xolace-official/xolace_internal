import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { diffFields, logActivity } from "./activity";
import { PICTURE_NEEDED_MESSAGE, PROFILE_LIMITS } from "./constants";
import { appError } from "./errors";
import { oneLine } from "./tasks";

/** Changes someone's own name, what they do or their line about themselves. */
export async function changeDetails(
  ctx: MutationCtx,
  user: Doc<"users">,
  args: { name?: string; title?: string; about?: string }
): Promise<void> {
  const next: { name?: string; title?: string; about?: string } = {};
  if (args.name !== undefined) {
    next.name = oneLine(args.name, "Your name", PROFILE_LIMITS.name);
    if (next.name === "") throw appError("INVALID_ARGUMENT", "Enter your name.");
  }
  if (args.title !== undefined) {
    next.title = oneLine(args.title, "What you do", PROFILE_LIMITS.title);
  }
  if (args.about !== undefined) {
    next.about = oneLine(args.about, "The line about you", PROFILE_LIMITS.about);
  }
  const changed = diffFields({ name: user.name, title: user.title, about: user.about ?? "" }, next);
  if (changed === null) return;
  await ctx.db.patch("users", user._id, changed.after);
  await logActivity(ctx, {
    teamId: user.teamId,
    actorId: user._id,
    entityType: "user",
    entityId: user._id,
    action: "user.profile_changed",
    ...changed,
  });
}

/** Joining needs a picture, so the team can tell who's who. */
export function requirePicture(user: Doc<"users">): void {
  if (user.pictureId === undefined) throw appError("INVALID_ARGUMENT", PICTURE_NEEDED_MESSAGE);
}
