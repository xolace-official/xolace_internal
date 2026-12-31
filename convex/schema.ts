import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import {
  someAccessValidator,
  activityEntityTypeValidator,
  extensionStatusValidator,
  extensionTypeValidator,
  chatEventValidator,
  feedbackKindValidator,
  featureStatusValidator,
  pushKindValidator,
  reactionValidator,
  roleValidator,
  settingKeyValidator,
  settingValueValidator,
  taskKindValidator,
  taskPriorityValidator,
  talkPointStatusValidator,
  taskStatusValidator,
  teamStatusValidator,
  verificationDecisionValidator,
  verificationStageValidator,
} from "./lib/validators";

/**
 * Cadence data model (docs/REQUIREMENTS.md → "Data model").
 *
 * Conventions:
 * - Points in time (deadlines, decisions, timestamps) are ms since epoch (`Date.now()`).
 *   A deadline picked as a date is stored as the end of that day in GMT.
 * - Calendar dates (daily logs) are "YYYY-MM-DD" strings in GMT.
 * - Index names list their fields: `by_a_and_b` indexes ["a", "b"].
 * - Deadlines, reviews, verifications and logs are never deleted; changes go to `activity`.
 */
export default defineSchema({
  // Convex Auth's tables (sessions, accounts, refresh tokens, ...). `users` is overridden below.
  ...authTables,

  // A company or group using Cadence. Everyone and everything below belongs to one
  // (convex/lib/teams.ts); `teamId` is unset only on rows from before teams, until teams:moveIn.
  teams: defineTable({
    name: v.string(),
    status: teamStatusValidator,
    // The person in charge: an admin nobody else can demote. Unset until they join, and on a team
    // from before heads existed.
    headId: v.optional(v.id("users")),
    // What the head has left to do (convex/myTeam.ts): 2 their profile, 3 the team's, 4 how to reach
    // it, 5 done but "your team is ready" not seen yet. Unset after that.
    setupStep: v.optional(v.number()),
    about: v.optional(v.string()),
    logoId: v.optional(v.id("_storage")),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    domain: v.optional(v.string()), // "acme.com": only its addresses can be invited
    closesAt: v.optional(v.number()), // closing: when it's erased
    // When it last went from set up, paused or closing to in use: days before that aren't missed.
    openedAt: v.optional(v.number()),
    // The head's copy of everything (convex/teamCopy.ts), kept for an hour.
    copyId: v.optional(v.id("_storage")),
    copyAt: v.optional(v.number()),
  })
    .index("by_logoId", ["logoId"])
    .index("by_copyId", ["copyId"])
    .index("by_status_and_closesAt", ["status", "closesAt"]),

  users: defineTable({
    teamId: v.optional(v.id("teams")),
    // Convex Auth's optional built-in fields. Cadence doesn't use them, but the library's
    // `users` shape includes them, so they stay for compatibility.
    image: v.optional(v.string()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),

    // Cadence fields. Always set by the sign-up callback in convex/lib/accounts.ts.
    name: v.string(),
    email: v.string(), // normalised: trimmed + lower-case
    title: v.string(), // free text ("CTO", "Head of Ops", ...); never used in permission logic
    role: roleValidator,
    access: v.optional(someAccessValidator), // levels set by hand, over the role's (lib/access.ts)
    isActive: v.boolean(),
    // Runs Cadence itself: makes and closes teams (convex/teams.ts). Only ever set from the CLI.
    isSuperAdmin: v.optional(v.boolean()),
    pushToken: v.optional(v.string()),
    timezone: v.string(), // IANA name, e.g. "Africa/Accra"
    about: v.optional(v.string()), // a line about themselves
    pictureId: v.optional(v.id("_storage")), // none: their initials show instead
    mutedPushes: v.optional(v.array(pushKindValidator)), // notifications they turned off
    emailVerificationTime: v.optional(v.number()), // when they confirmed the address is theirs
    // They deleted their account (convex/accountDelete.ts): when it's erased. Unset again after.
    deletesAt: v.optional(v.number()),
    erasedAt: v.optional(v.number()), // only their id is left, for the team's record
    needsProfile: v.optional(v.boolean()), // just joined: "Finish your profile" shows once
    welcomedAt: v.optional(v.number()), // first opened the team's chat: when Cadence's welcome came
  })
    // "email" and "phone" are the index names Convex Auth expects.
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_pushToken", ["pushToken"])
    .index("by_pictureId", ["pictureId"])
    .index("by_deletesAt", ["deletesAt"])
    .index("by_teamId_and_isActive", ["teamId", "isActive"]),

  features: defineTable({
    teamId: v.optional(v.id("teams")),
    title: v.string(),
    description: v.string(),
    expectedResult: v.string(),
    sourceNote: v.string(), // e.g. which meeting the feature came from
    deadline: v.number(),
    status: featureStatusValidator,
    createdBy: v.id("users"),
  })
    .index("by_teamId_and_status_and_deadline", ["teamId", "status", "deadline"])
    .index("by_teamId_and_deadline", ["teamId", "deadline"]),

  tasks: defineTable({
    teamId: v.optional(v.id("teams")),
    featureId: v.id("features"),
    title: v.string(),
    description: v.string(),
    kind: taskKindValidator, // "code" tasks must name a peer reviewer
    acceptanceCriteria: v.array(v.string()),
    // Owner and deadline are unset only while a task is "proposed" or "declined"; mutations
    // enforce them for every live status.
    ownerId: v.optional(v.id("users")),
    peerReviewerId: v.optional(v.id("users")), // set for code tasks
    // The others who review the code, if any: any one of them decides (lib/reviewers.ts).
    alsoReviewerIds: v.optional(v.array(v.id("users"))),
    // One of several made from the same talk point (a task each): that point.
    talkPointId: v.optional(v.id("talkPoints")),
    proposedBy: v.optional(v.id("users")), // set when a member proposed the task
    declineReason: v.optional(v.string()), // set when the admin declines a proposal
    deadline: v.optional(v.number()),
    originalDeadline: v.optional(v.number()),
    priority: taskPriorityValidator,
    status: taskStatusValidator,
    progress: v.number(), // 0–100
    countsAsLate: v.boolean(), // an approved extension counted as late (convex/lib/lateRule.ts)
    // Set by the hourly overdue job (convex/overdue.ts) once the deadline passes without
    // verification; cleared when the deadline moves to a later date.
    overdueSince: v.optional(v.number()),
    submittedAt: v.optional(v.number()),
    verifiedAt: v.optional(v.number()),
  })
    .index("by_featureId_and_status", ["featureId", "status"])
    .index("by_ownerId_and_status", ["ownerId", "status"])
    .index("by_ownerId_and_deadline", ["ownerId", "deadline"])
    .index("by_teamId_and_status_and_deadline", ["teamId", "status", "deadline"])
    .index("by_peerReviewerId_and_status", ["peerReviewerId", "status"])
    .index("by_proposedBy_and_status", ["proposedBy", "status"])
    // The overdue job: tasks of a status not yet flagged, past their deadline.
    .index("by_status_and_overdueSince_and_deadline", ["status", "overdueSince", "deadline"]),

  // One for each of a task's `alsoReviewerIds`, to find the tasks someone reviews.
  taskReviewers: defineTable({
    taskId: v.id("tasks"),
    userId: v.id("users"),
  })
    .index("by_taskId", ["taskId"])
    .index("by_userId", ["userId"]),

  extensionRequests: defineTable({
    teamId: v.optional(v.id("teams")),
    taskId: v.id("tasks"),
    requestedBy: v.id("users"),
    requestedAt: v.number(),
    currentDeadline: v.number(),
    requestedDeadline: v.number(),
    reason: v.string(),
    type: extensionTypeValidator,
    status: extensionStatusValidator,
    // The requested date is later than the feature's deadline (when asked): approving it moves
    // the feature's deadline too.
    beyondFeatureDeadline: v.boolean(),
    // Team rules' late window when it was asked for: the late rule uses this, so changing the
    // window later doesn't change how a waiting request is judged.
    lateWindowHours: v.optional(v.number()),
    reviewerId: v.optional(v.id("users")), // who decided
    decidedAt: v.optional(v.number()),
    decisionNote: v.optional(v.string()), // required when declined
    countsAsLate: v.optional(v.boolean()), // set when approved (convex/lib/lateRule.ts)
  })
    .index("by_taskId_and_status", ["taskId", "status"])
    .index("by_teamId_and_status", ["teamId", "status"])
    .index("by_requestedBy", ["requestedBy"]),

  verifications: defineTable({
    teamId: v.optional(v.id("teams")),
    taskId: v.id("tasks"),
    stage: verificationStageValidator,
    submittedBy: v.id("users"),
    note: v.string(),
    proofUrl: v.optional(v.string()), // link, PR or build URL
    proofStorageId: v.optional(v.id("_storage")), // screenshot in Convex file storage
    decision: v.optional(verificationDecisionValidator), // unset while pending
    reviewerId: v.optional(v.id("users")),
    reason: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    // Verification only: which acceptance criteria the verifier ticked (`criteriaMet`), against
    // the criteria as they were then (`criteria`; the plan can change once it's sent back).
    criteriaMet: v.optional(v.array(v.boolean())),
    criteria: v.optional(v.array(v.string())),
    // Set when a pending request is taken back (by the owner, or an admin when the peer reviewer
    // has left); it is then neither pending nor decided.
    withdrawnAt: v.optional(v.number()),
  })
    .index("by_proofStorageId", ["proofStorageId"])
    .index("by_taskId", ["taskId"])
    // Waiting requests: no decision and not taken back (`waiting` reads only these).
    .index("by_teamId_and_stage_and_decision_and_withdrawnAt", [
      "teamId",
      "stage",
      "decision",
      "withdrawnAt",
    ]),

  // One per person per GMT day, written that day (convex/dailyLogs.ts). Editable until the day
  // ends, then locked; never deleted. A weekend log is one line (`done`) with no tasks.
  dailyLogs: defineTable({
    teamId: v.optional(v.id("teams")),
    userId: v.id("users"),
    date: v.string(), // "YYYY-MM-DD" in GMT
    isWeekend: v.boolean(),
    done: v.string(),
    next: v.optional(v.string()),
    blockers: v.optional(v.string()),
    taskIds: v.array(v.id("tasks")),
    updatedAt: v.optional(v.number()), // set by the last edit (ms)
    edits: v.optional(v.number()), // how many times it's been edited (capped: DAILY_LOG_LIMITS)
  })
    .index("by_userId_and_date", ["userId", "date"])
    .index("by_teamId_and_date", ["teamId", "date"]),

  // A weekday someone didn't log, recorded just after it ended (dailyLogs.recordMissed). Part of
  // the record like the logs: never deleted, and a missed day can't be logged afterwards.
  missedDays: defineTable({
    teamId: v.optional(v.id("teams")),
    userId: v.id("users"),
    date: v.string(), // "YYYY-MM-DD" in GMT, Monday to Friday
  })
    .index("by_userId_and_date", ["userId", "date"])
    .index("by_teamId_and_date", ["teamId", "date"]),

  comments: defineTable({
    taskId: v.id("tasks"),
    authorId: v.id("users"),
    body: v.string(),
  }).index("by_taskId", ["taskId"]),

  // A meeting or a chat the team wrote down (convex/talks.ts), as the points talked about.
  talks: defineTable({
    teamId: v.optional(v.id("teams")),
    title: v.string(),
    date: v.string(), // the day it happened, "YYYY-MM-DD" in GMT
    createdBy: v.id("users"),
  }).index("by_teamId_and_date", ["teamId", "date"]),

  // One thing talked about, for one person or for everyone, and what became of it. Never deleted.
  talkPoints: defineTable({
    teamId: v.optional(v.id("teams")),
    talkId: v.id("talks"), // the talk it was first written down in
    firstDate: v.string(), // the earliest day it was talked about
    text: v.string(),
    forUserId: v.optional(v.id("users")), // unset: for everyone
    createdBy: v.id("users"),
    status: talkPointStatusValidator,
    timesTalked: v.number(),
    // Set once it's a task. Given to several people it's a task each (`taskIds`, all of them), and
    // this is one not done yet, until they all are.
    taskId: v.optional(v.id("tasks")),
    taskIds: v.optional(v.array(v.id("tasks"))),
    copiesDone: v.optional(v.number()), // how many of `taskIds` are verified
    note: v.optional(v.string()), // what was decided, or why it was dropped
    settledBy: v.optional(v.id("users")), // who decided or dropped it
    settledAt: v.optional(v.number()),
  })
    .index("by_teamId_and_status_and_firstDate", ["teamId", "status", "firstDate"])
    .index("by_forUserId_and_status", ["forUserId", "status"])
    .index("by_taskId", ["taskId"]),

  // Every talk a point was in: its first, and each one it was brought up in again.
  talkMentions: defineTable({
    talkId: v.id("talks"),
    pointId: v.id("talkPoints"),
  }).index("by_talkId", ["talkId"]),

  activity: defineTable({
    teamId: v.optional(v.id("teams")),
    actorId: v.optional(v.id("users")), // unset for scheduled jobs
    entityType: activityEntityTypeValidator,
    entityId: v.string(),
    action: v.string(), // e.g. "user.signed_up", "task.status_changed"
    before: v.optional(v.any()),
    after: v.optional(v.any()),
    timestamp: v.number(),
    // The task an entry is about (its own changes, its comments, its extension requests), so a
    // task page can show its history. Unset for entries about anything else.
    taskId: v.optional(v.id("tasks")),
  })
    .index("by_entityType_and_entityId", ["entityType", "entityId"])
    // The feed: a team's entries in the order they were written, which the next index can't give.
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes
    .index("by_teamId", ["teamId"])
    .index("by_teamId_and_actorId", ["teamId", "actorId"])
    .index("by_taskId", ["taskId"]),

  // When each person last had the Activity page open, for "new since you last looked" and the
  // sidebar's count. Its own table, not a field on `users`: it changes on every visit, and every
  // query that reads the team (most of them) would re-run with it.
  activitySeen: defineTable({
    userId: v.id("users"),
    seenAt: v.number(),
    feedbackSeenAt: v.optional(v.number()), // the same for Feedback
  }).index("by_userId", ["userId"]),

  // Problems and suggestions people send (convex/feedback.ts), each to people on their team or to
  // whoever runs Cadence. Only those in it can read it: sent to several "each on their own", it's a
  // row each. Never deleted.
  feedback: defineTable({
    teamId: v.optional(v.id("teams")),
    userId: v.id("users"),
    forUserIds: v.optional(v.array(v.id("users"))), // together; unset: whoever runs Cadence
    kind: feedbackKindValidator,
    text: v.string(),
    version: v.string(), // of the app
    phone: v.string(), // e.g. "ios 26.1"
    // One each, so never more than a few.
    reactions: v.optional(v.array(v.object({ userId: v.id("users"), as: reactionValidator }))),
    // Unset on the first ones ever sent, from before anyone could write back.
    replies: v.optional(v.number()), // how many
    // The last thing written in it, by whom: the list's order, and "something new".
    lastAt: v.optional(v.number()),
    lastBy: v.optional(v.id("users")),
  })
    .index("by_teamId", ["teamId"])
    .index("by_userId_and_lastAt", ["userId", "lastAt"])
    .index("by_forUserIds_and_lastAt", ["forUserIds", "lastAt"]), // only for Cadence's own

  // Each person on the team a piece of feedback is for, with a copy of its last change: their list.
  feedbackPeople: defineTable({
    teamId: v.optional(v.id("teams")),
    feedbackId: v.id("feedback"),
    userId: v.id("users"),
    lastAt: v.number(),
    lastBy: v.id("users"),
  })
    .index("by_teamId", ["teamId"])
    .index("by_feedbackId", ["feedbackId"])
    .index("by_userId_and_lastAt", ["userId", "lastAt"]),

  // What's written back and forth under a piece of feedback. Anyone in it can answer.
  feedbackReplies: defineTable({
    teamId: v.optional(v.id("teams")),
    feedbackId: v.id("feedback"),
    userId: v.id("users"),
    text: v.string(),
  })
    .index("by_feedbackId", ["feedbackId"])
    .index("by_teamId", ["teamId"]),

  // Chats (convex/chats.ts): one is the team's own (made the first time it's used), the rest groups.
  chats: defineTable({
    teamId: v.optional(v.id("teams")),
    isTeam: v.boolean(),
    // Between two people: their ids, in order, as one ("<id>_<id>"). It has no name, picture or admin.
    direct: v.optional(v.string()),
    // Stream has it, with the right people in it (convex/stream.ts).
    isOnStream: v.optional(v.boolean()),
    name: v.optional(v.string()), // unset: the team's
    pictureId: v.optional(v.id("_storage")), // unset on the team's own: its logo
    // A group's one admin: who made it, until they leave (lib/chats.ts, `adminOf`).
    adminId: v.optional(v.id("users")),
  })
    .index("by_teamId_and_isTeam", ["teamId", "isTeam"])
    .index("by_direct", ["direct"])
    .index("by_pictureId", ["pictureId"]),

  // How Stream was last set up from this deployment, one row (convex/stream.ts): `setUp` runs again
  // when the app there, or what we ask of it, changes.
  chatSetup: defineTable({ setup: v.string() }),

  // Who is in a group; in the team's own chat, only who has muted it (everyone is in it).
  chatPeople: defineTable({
    teamId: v.optional(v.id("teams")),
    chatId: v.id("chats"),
    userId: v.id("users"),
    since: v.number(), // they see messages from here on
    isMuted: v.boolean(),
    seenAt: v.optional(v.number()), // only on rows from before `chatSeen`
  })
    .index("by_teamId", ["teamId"])
    .index("by_userId", ["userId"])
    .index("by_chatId_and_userId", ["chatId", "userId"]),

  // Messages are on Stream (convex/stream.ts). These two tables hold what was written before that, on
  // deployments that had chats then; nothing is added to them.
  chatSeen: defineTable({
    teamId: v.optional(v.id("teams")),
    chatId: v.id("chats"),
    userId: v.id("users"),
    at: v.number(), // the newest message they've seen, by when it was written
  })
    .index("by_teamId", ["teamId"])
    .index("by_userId", ["userId"])
    .index("by_chatId_and_userId", ["chatId", "userId"]),

  chatMessages: defineTable({
    teamId: v.optional(v.id("teams")),
    chatId: v.id("chats"),
    userId: v.id("users"),
    text: v.string(), // "" for a photo or a task alone, an event, or once it's deleted
    photoId: v.optional(v.id("_storage")),
    taskId: v.optional(v.id("tasks")), // a task shown in the chat
    deletedAt: v.optional(v.number()), // whoever wrote it took it back: only that is left
    replyTo: v.optional(v.id("chatMessages")),
    event: v.optional(chatEventValidator),
    // One each, so never more than the people in it.
    reactions: v.optional(v.array(v.object({ userId: v.id("users"), as: reactionValidator }))),
  })
    .index("by_teamId", ["teamId"])
    .index("by_chatId", ["chatId"])
    .index("by_photoId", ["photoId"]),

  invites: defineTable({
    teamId: v.optional(v.id("teams")),
    email: v.string(), // normalised: trimmed + lower-case
    role: roleValidator,
    title: v.string(),
    // Levels lower than the role's: whoever invited them couldn't give more than they had.
    access: v.optional(someAccessValidator),
    // The team's head, invited by the super admin: their name as it was typed, to start from.
    isHead: v.optional(v.boolean()),
    name: v.optional(v.string()),
    // To run Cadence, on no team (teams:inviteSuperAdmin, from the CLI only).
    isSuperAdmin: v.optional(v.boolean()),
    invitedBy: v.optional(v.id("users")), // unset for invites created by the seed
    // One-time sign-up code (convex/lib/inviteCodes.ts), cleared once used. Sign-up needs the
    // email AND this code, before `expiresAt`. Invites from before codes existed have neither
    // and can't be used until an admin issues a code.
    code: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    usedAt: v.optional(v.number()),
    usedBy: v.optional(v.id("users")),
    // The secret in the email's button, hashed: joining with it confirms the address (nobody else,
    // admins included, ever sees it).
    proofHash: v.optional(v.string()),
    // How emailing the current code went (convex/emails.ts); unset when it wasn't emailed.
    emailStatus: v.optional(v.union(v.literal("sending"), v.literal("sent"), v.literal("failed"))),
  })
    .index("by_email", ["email"])
    .index("by_teamId", ["teamId"])
    .index("by_isHead_and_teamId_and_usedAt", ["isHead", "teamId", "usedAt"]),

  // Password reset codes an admin issued (convex/passwords.ts). Only a hash of the code is kept;
  // a code works once, before `expiresAt`, and `attempts` wrong tries end it. Issuing a new one
  // removes the person's unused ones. The activity log holds the record, never the code.
  passwordResets: defineTable({
    userId: v.id("users"),
    codeHash: v.string(), // SHA-256 hex of the normalised code
    issuedBy: v.optional(v.id("users")), // unset when emailed, or issued from the CLI
    expiresAt: v.number(),
    attempts: v.number(),
    usedAt: v.optional(v.number()),
  }).index("by_userId", ["userId"]),

  // The code emailed to someone to confirm their address: one each, hashed, deleted once used.
  emailConfirmations: defineTable({
    userId: v.id("users"),
    codeHash: v.string(),
    expiresAt: v.number(),
    attempts: v.number(),
  }).index("by_userId", ["userId"]),

  // Emails people can ask for again, counted so nobody's inbox can be flooded (lib/email.ts).
  emailSends: defineTable({
    userId: v.id("users"),
    kind: v.union(v.literal("confirm"), v.literal("reset")),
    sentAt: v.number(),
  }).index("by_userId_and_kind", ["userId", "kind"]),

  // Versions of the app that phones can get (convex/releases.ts), one row each, the newest last. Not
  // any team's: the same for everyone.
  releases: defineTable({
    version: v.string(), // "1.2.3"
    notes: v.string(), // what's new, for people to read
    runtimeVersion: v.string(), // the builds it fits (app.json)
    isRequired: v.boolean(), // everyone must have it
    // Where the build is, for a phone whose own is too old for the update.
    iosUrl: v.optional(v.string()),
    androidUrl: v.optional(v.string()),
  }),

  settings: defineTable({
    teamId: v.optional(v.id("teams")),
    key: settingKeyValidator,
    value: settingValueValidator,
    updatedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
  }).index("by_teamId_and_key", ["teamId", "key"]),
});
