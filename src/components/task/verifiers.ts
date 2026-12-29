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
    return "Nobody can check an admin's task yet: an admin needs to choose who checks an admin's work, in Team rules.";
  }
  if (decider.isOwner) {
    return isMine
      ? "You check admins' work, so nobody else can check yours. An admin can choose someone else in Team rules."
      : `Nobody can check it: ${decider.name} checks admins' work and this task is theirs. An admin can choose someone else in Team rules.`;
  }
  return null;
}

/**
 * To the task's owner: "An admin checks it." / "Ama, the admin task reviewer, checks it." (or
 * why nobody can).
 */
export function verifiedBy(decider: Decider): string {
  if (decider.kind === "admins") return "An admin checks it.";
  return nobodyVerifies(decider, true) ?? `${decider.name} checks it.`;
}

/** "Waiting for an admin to check it." / "Waiting for Ama, the admin task reviewer, …". */
export function waitingToVerify(decider: Decider): string {
  if (decider.kind === "admins") return "Waiting for an admin to check it.";
  return nobodyVerifies(decider, false) ?? `Waiting for ${decider.name} to check it.`;
}
