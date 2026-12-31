import type { Id } from "@convex/_generated/dataModel";
import {
  ACCESS_OF_ROLE,
  isWithin,
  mayManage,
  reaches,
  setByHand,
  type Access,
} from "@convex/lib/access";
import { RESET_CODE } from "@convex/lib/constants";
import type { Role } from "@convex/lib/validators";

import type { SheetAction } from "@/components/ui/action-sheet";

/**
 * What you can do to `person` from the People page, each asking first. It mirrors the
 * server's rules (convex/users.ts, convex/passwords.ts) so the sheet never offers what would be
 * refused: nobody deactivates themselves or resets their own password, and the last active admin
 * stays an admin, as does the head. Empty when there's nothing.
 */
export function personActions({
  person,
  myId,
  activeAdmins,
  isReviewer,
  isHead,
  mine,
  setRole,
  setActive,
  resetPassword,
}: {
  person: {
    _id: Id<"users">;
    name: string;
    role: Role;
    can: Access;
    isActive: boolean;
    isDeleted: boolean;
  };
  myId: Id<"users">;
  activeAdmins: number;
  /** They're the admin task reviewer (Team rules). */
  isReviewer: boolean;
  /** They're the head of the team: only handing over changes that. */
  isHead: boolean;
  /** What you can do: nobody touches someone who can do more, or gives more than they have. */
  mine: Access;
  setRole: (role: Role) => Promise<void>;
  setActive: (isActive: boolean) => Promise<void>;
  /** Issues a one-time reset code (passwords.issueResetCode); the page shows it once the card has closed. */
  resetPassword: () => Promise<void>;
}): SheetAction[] {
  const first = person.name.trim().split(/\s+/)[0] ?? person.name;
  const isMe = person._id === myId;

  if (!reaches(mine, "people", "manage") || !mayManage(mine, person.can)) return [];

  // Only they can keep it, by signing in.
  if (person.isDeleted) return [];

  if (!person.isActive) {
    return [
      {
        key: "reactivate",
        label: "Reactivate",
        description: "They can sign in again and be given work.",
        confirm: {
          title: `Reactivate ${first}?`,
          message: "They can sign in again with their email and password, and be given work.",
          label: "Reactivate",
        },
        run: () => setActive(true),
      },
    ];
  }

  if (isHead || (person.role === "admin" && activeAdmins <= 1)) return [];

  const actions: SheetAction[] = [];
  if (!isMe && isWithin(person.can, mine)) {
    actions.push({
      key: "reset-password",
      label: "Reset password",
      description: "A one-time code for them to set a new password.",
      confirm: {
        title: `Reset ${first}'s password?`,
        message: `You'll get a code to give ${first}. It works once, for ${RESET_CODE.hours} hours. Using it signs them out everywhere else.`,
        label: "Get a code",
      },
      run: resetPassword,
    });
  }
  const wasSet = setByHand(person.role, person.can) !== undefined;
  const afresh = wasSet ? " This replaces the levels set for them." : "";
  if (person.role === "member") {
    if (isWithin(ACCESS_OF_ROLE.admin, mine))
      actions.push({
        key: "make-admin",
        label: "Make admin",
        description: "Plans features, assigns and approves work, and manages the team.",
        confirm: {
          title: `Make ${first} an admin?`,
          message: `Admins can do everything on the team, except lead it.${afresh}`,
          label: "Make admin",
        },
        run: () => setRole("admin"),
      });
  } else {
    actions.push({
      key: "make-member",
      label: isMe ? "Make me a member" : "Make member",
      description: "Works on their tasks and suggests new ones.",
      destructive: isMe,
      confirm: isMe
        ? {
            title: "Give up admin?",
            message:
              "You lose the admin tools straight away. Only someone else can give them back.",
            label: "Make me a member",
          }
        : {
            title: `Make ${first} a member?`,
            message: `They keep their tasks, but can't plan or approve work any more.${afresh}`,
            label: "Make member",
          },
      run: () => setRole("member"),
    });
  }

  if (!isMe) {
    actions.push({
      key: "deactivate",
      label: "Deactivate",
      description: "Signs them out everywhere until someone reactivates them.",
      destructive: true,
      confirm: {
        title: `Deactivate ${first}?`,
        message: `They're signed out and can't come back until someone reactivates them. Their tasks stay.${
          isReviewer ? " They also check admins' work, so choose someone else in Team rules." : ""
        }`,
        label: "Deactivate",
      },
      run: () => setActive(false),
    });
  }
  return actions;
}
