import { retrieveAccount } from "@convex-dev/auth/server";

import type { ActionCtx } from "../_generated/server";
import { appError } from "./errors";

/**
 * Refuses unless this is the password of the account with `email`, with the sign-in screen's
 * limit on wrong tries: asked again before a big change, so a phone left unlocked isn't enough.
 */
export async function checkPassword(
  ctx: ActionCtx,
  email: string,
  password: string
): Promise<void> {
  // Hashing a huge input is slow; nobody's password is this long.
  if (password.length > 256) {
    throw appError("INVALID_ARGUMENT", "That isn't your current password.");
  }
  try {
    await retrieveAccount(ctx, {
      provider: "password",
      account: { id: email, secret: password },
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("TooManyFailedAttempts")) {
      throw appError("INVALID_ARGUMENT", "Too many wrong tries. Wait a while, then try again.");
    }
    throw appError("INVALID_ARGUMENT", "That isn't your current password.");
  }
}
