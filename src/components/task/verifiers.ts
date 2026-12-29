import type { Decider } from "@convex/lib/extensions";

/**
 * Who verifies a task, in words. The same people as for requests for more time
 * (convex/lib/extensions.ts → deciderOf): an admin, or for an admin's own task the admin task
 * reviewer from Team rules (the other admins when the reviewer can't). Nobody verifies their own.
 */

/**
 * Why nobody can verify it, or null when someone can. `isMine`: said to the task's owner (when
 * the reviewer owns it, that's the reviewer themself).
 */
function nobodyVerifies(decider: Decider, isMine: boolean): string | null {
  if (decider.kind === "admins") return null;
  if (decider.name === null) {
    return "Nobody can check an admin's task yet: someone needs to choose who checks an admin's work, in Team rules.";
  }
  if (decider.isOwner) {
    return isMine
      ? "You check admins' work, so nobody else can check yours. Someone else can be chosen in Team rules."
      : `Nobody can check it: ${decider.name} checks admins' work and this task is theirs. Someone else can be chosen in Team rules.`;
  }
  return null;
}

/**
 * To the task's owner: "Someone who checks finished work looks at it." / "Ama, the admin task reviewer, checks it." (or
 * why nobody can).
 */
export function verifiedBy(decider: Decider): string {
  if (decider.kind === "admins") return "Someone who checks finished work looks at it.";
  return nobodyVerifies(decider, true) ?? `${decider.name} checks it.`;
}

/** "Waiting to be checked." / "Waiting for Ama, the admin task reviewer, …". */
export function waitingToVerify(decider: Decider): string {
  if (decider.kind === "admins") return "Waiting to be checked.";
  return nobodyVerifies(decider, false) ?? `Waiting for ${decider.name} to check it.`;
}
