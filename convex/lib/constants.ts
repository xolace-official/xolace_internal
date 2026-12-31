/**
 * Constants shared by Convex functions and the app. Keep this file free of
 * server-only imports so the app can import it.
 */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * Daily logs (Phase 5): how long each part may be, and how many tasks one log links. A weekday
 * log has the four parts; a weekend log is one optional line.
 */
export const DAILY_LOG_LIMITS = {
  done: 2000,
  next: 1000,
  blockers: 1000,
  weekendLine: 280,
  taskIds: 20,
  /** Edits per log (each is an activity entry): far more than a person needs in a day. */
  edits: 50,
} as const;

/**
 * Peer review and verification (Phase 6): a request's or decision's note, a proof link, how many
 * times an owner can take requests back on one task (each request is kept for good, so asking
 * and taking back can't go on for ever; past it, a request waits for its reviewer's decision),
 * and how many of a task's newest requests are read (all a decision needs).
 */
export const REVIEW_LIMITS = {
  note: 1000,
  url: 500,
  takeBacksPerTask: 50,
  readWindow: 200,
} as const;

/**
 * Talks (convex/talks.ts): how long each part may be, how many points one talk holds, and how much
 * the Talks tab reads (points not done, for each of the two such statuses; the newest talks).
 */
export const TALK_LIMITS = {
  title: 120,
  point: 300,
  note: 1000,
  pointsPerTalk: 30,
  notDone: 200,
  recentTalks: 30,
} as const;

/** How many people one task can be given to at once: each gets a task of their own. */
export const MAX_TASK_PEOPLE = 100;
/** How many people can review one task's code. */
export const MAX_REVIEWERS = 20;
/** How many people one piece of feedback can go to at once. */
export const MAX_FEEDBACK_PEOPLE = 20;

/** Chats (convex/chats.ts). */
export const CHAT_LIMITS = {
  name: 60,
  text: 2000,
  people: 200,
  /** Chats one person can be in, one-to-one ones included. */
  groups: 100,
  /** How long you can take back what you wrote. */
  deleteMinutes: 60,
  /** And change it. The app keeps to this one; Stream only knows it's yours. */
  editMinutes: 15,
  pollQuestion: 120,
  pollOption: 80,
  pollOptions: 10,
  /** The biggest file sent in a chat. */
  fileMegabytes: 25,
} as const;
/** What a team's own chat goes by, in links too. */
export const TEAM_CHAT = "team";

/** How long an invite (and its code) stays usable. */
export const INVITE_DAYS = 14;

/**
 * The one message for every failed sign-up: no invite, wrong or expired code, or an existing
 * account. Using a single message means sign-up never reveals who is invited or registered.
 */
export const INVITE_REJECTED_MESSAGE =
  "We couldn't create your account. Check your email and invite code, or ask an admin for a new code.";

/**
 * Password reset codes (convex/passwords.ts): an admin issues one, the person uses it once, with
 * a new password, within `hours`; `attempts` wrong tries end it.
 */
export const RESET_CODE = { hours: 24, attempts: 5 } as const;

/** Codes sent by email, to confirm an address or reset a password: the same rules. */
export const EMAILED_CODE = RESET_CODE;

/** Emails someone can ask for again: at most one every `waitSeconds`, and `perDay` a day. */
export const EMAIL_LIMITS = { waitSeconds: 60, perDay: 5 } as const;

/**
 * The one message for every failed reset: unknown or deactivated email, no code, a wrong, used or
 * expired code. One message means the reset screen never reveals who has an account.
 */
export const RESET_REJECTED_MESSAGE =
  "That reset code doesn't work. Check your email and the code, or ask an admin for a new one.";

/**
 * The Activity page (Phase 7, website): the sidebar counts changes since you last looked up to
 * `unseenCap` (shown as "99+" past that), and "About me" follows at most `aboutTasks` tasks.
 */
export const ACTIVITY_LIMITS = { unseenCap: 100, aboutTasks: 400 } as const;

/** Your own details (convex/account.ts): how long each may be, and a problem you report. */
export const PROFILE_LIMITS = { name: 80, title: 80, about: 140, problem: 1000 } as const;

/** A team's own details, and how long a closing team can still be brought back. */
export const TEAM_LIMITS = { name: 60, about: 140, phone: 30, email: 254, domain: 100 } as const;
export const TEAM_CLOSE_DAYS = 30;
/** Monday to Friday; how long someone who deleted their account has to change their mind. */
export const DELETE_WORKING_DAYS = 14;

/** Profile pictures and logos: the kinds of file, and the biggest one kept (8 MB). */
export const PICTURE_LIMITS = {
  types: ["image/jpeg", "image/png", "image/webp"],
  bytes: 8 * 1024 * 1024,
} as const;

/** Finishing your profile without a picture (shared with the app). */
export const PICTURE_NEEDED_MESSAGE = "Add a picture of you first.";
