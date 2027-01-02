# Cadence

Internal task and accountability app for the four cofounders (CEO, CTO, CMO/CDO, COO). Every
task has one owner and one deadline, everyone sees everything, daily work is logged, and nothing
is done until it is verified.

- **New to the project? Start with [docs/HANDOVER.md](docs/HANDOVER.md):** where things stand,
  what's left for version 1, and the access you need.
- **Full spec:** [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) (the original, 22 Oct 2026; where
  the app differs, this file and FEATURES.md describe what's built).
- **What's built, screen by screen, in plain language:** [docs/FEATURES.md](docs/FEATURES.md).
  **Update it whenever a feature or screen changes.** The project lead also kept a shareable copy
  as a claude.ai page that only they can update, so it may lag behind; the file is the one to
  trust.

"The project lead" below means whoever led Cadence's first build (Oct–Dec 2026); their decisions
stand until the team changes them.

## Stack

- **App:** Expo SDK 58 (React Native 0.88, React 19.3), TypeScript strict, Expo Router (routes in
  `src/app`). **Phones only: iOS and Android, no website** (the team's call, Dec 2026). It has to run in
  **Expo Go**, so no package with native code that Expo Go doesn't already have.
- **UI:** the shared kit in `src/components/ui/` on React Native primitives, with Uniwind (Tailwind v4
  classes via `className`) and HeroUI Native's theme. **Two themes:** black and a warm off-white
  (`#FEFAF3`), System, Light or Dark (`src/global.css`).
- **Graphics:** `@shopify/react-native-skia` for the welcome dot animation (Skia is in Expo Go).
- **Backend:** Convex (database, functions, auth, crons). Convex Auth 0.0.101 with the
  Password provider. Never go below 0.0.99 (earlier versions have critical advisories). Stay on
  0.0.x: 2.0 is out, but moving to it is a migration for the team to decide on.
- **Package manager:** bun (`bun install`, `bun add`, `bunx …`). Use `bunx expo install` for
  Expo/React Native packages so versions match the SDK.

## Folder structure

```
src/app/                 Expo Router routes
  _layout.tsx            Providers, offline banner, auth gate (Stack.Protected)
  (auth)/                welcome, sign-in → password; sign-up (email + code) → about-you (name +
                         password); reset-password. What was typed is kept in auth/auth-draft.tsx
  (app)/(tabs)/          Board (index), Tasks (my-tasks), Talks, Logs, Profile
  (app)/features/ tasks/ talks/ logs/ board/ activity.tsx settings/   Pages and modal forms
src/components/
  ui/                    The kit. Pages: page, detail-page, section, line-list, see-all, tabs.
                         Rows: list-row, tick, people-stack, progress-ring, progress-bar. Cards:
                         sheet + sheet-header, save-sheet, action-sheet, confirm-dialog (yes or no),
                         popup-menu, select-list. Loading: skeleton, pull-to-refresh, spinner. Empty: empty-state (its pictures: empty-art).
                         Also calendar, message-box (a comment or reply).
                         Buttons: pill-button (PillButton, PillRow, LinkButton), round-button.
                         Also toast, note, sym (icons), theme.ts (usePageColors)
  board/ task/ feature/ talks/ logs/ activity/ people/ team-rules/ settings/ auth/   Each screen's parts
  planning/              Forms: field, option-picker, date-field, criteria-editor, password-field,
                         task-form, feature-form, use-unsaved-guard, form-error, admin-only, not-found
src/constants/           theme.ts (spacing, type and button tokens), labels.ts (the words for each enum)
src/lib/                 Convex client, theme choice, errors, push, use-refresh, initials, hooks
convex/                  Backend (deployed by `bunx convex dev`)
  schema.ts              All tables + indexes
  convex.config.ts       App config: typed deployment env vars (CADENCE_DEMO), read via `env`
  auth.ts                Convex Auth: Password provider, invite gate (email + one-time code),
                         inactive gate
  emails.ts              Internal: sends every email through Resend (queued from lib/email.ts)
  teams.ts               The super admin's: list, get, create, rename, emailHeadAgain, start, change (an
                         action, password again: pause, close, a new head). Internal:
                         inviteSuperAdmin, removeSuperAdmin and moveIn (CLI), runForEach (the hourly jobs, a team in use at a time)
  myTeam.ts              Your team: get; the head's update, setLogo, setup steps (saveProfile, saveTeam,
                         finishSetup, seenReady) and handOver (password again)
  teamCopy.ts teamErase.ts   The head's copy of everything (a page at /copy/<id>, gone after an hour);
                         erasing a closed team once its 30 days are up (cron, hourly)
  users.ts invites.ts settings.ts   Public functions (invites: list, create, renew (new code),
                         revoke; internal newCode for the CLI)
  accountDelete.ts       start (action, password), cancel; internal eraseDue (cron, hourly), scrubActivity
  chats.ts               list, task (one shown in a message), make, direct (not offered in the app yet), addPeople,
                         removePerson, leave, rename, setPicture, uploadUrl, setMuted; internal: what Stream
                         needs to know, and heard (its webhook → our pushes)
  stream.ts              connect (action: a token for your chats); internal setUp and the jobs that
                         keep Stream's people and groups like ours
  streamZip.ts           Reads a chat's export from Stream, for the head's copy
  strayFiles.ts          Internal (cron, daily): deletes uploads nothing used within a day
  releases.ts            App versions: newerThan (anyone, signed in or not), list + setRequired (super
                         admin); internal check + announce (scripts/send-update.mjs)
  feedback.ts            send, reply, react, list, get, seen, markSeen (private: the people in it)
  passwords.ts           issueResetCode (admin: a one-time reset code for someone else),
                         resetWithCode (signed out: email + code + new password; signs them out
                         everywhere), internal newResetCode (CLI)
  push.ts                savePushToken / clearPushToken (the signed-in phone), internal send
                         (Expo's push service; forgets phones Expo says are gone), forgetTokens
  features.ts            list, get, create, update, markShipped (admin; from Internal testing);
                         internal rollUpStages (CLI, once per deployment)
  reviews.ts             requestPeerReview + submit + withdraw (owner), decidePeerReview (the
                         peer reviewer), verify (verifiers: loadDeciders), forTask (history +
                         what you can do), waiting (yours to review or verify)
  tasks.ts               board (filters; unshipped features unless one is picked), waitingCount,
                         get, mine, proposals, create, update (admin),
                         propose (anyone), approveProposal, declineProposal (admin),
                         postUpdate (owner: status, progress, note)
  extensions.ts          request (owner), decide (admins; the admin task reviewer for an
                         admin's own task), withdraw (the asker), forTask (with canRequest),
                         pending (all waiting, with canDecide)
  comments.ts            add (anyone; no edit/delete: part of the record)
  activity.ts            feed (paginated; `kind` (lib/activityKinds.ts) and `aboutMe` filters;
                         invites hidden from members), forTask (a task's history), seen + markSeen
                         (each person's "last looked" bookmark, `activitySeen`; the count of
                         others' changes since, capped at `ACTIVITY_LIMITS.unseenCap`), lastActive
  overdue.ts + crons.ts  flag: hourly job that sets tasks.overdueSince once a deadline passes
  digest.ts              hourly (cron, a minute past each hour): the morning digest at its
                         hour, the weekday log reminder at its (Team rules times are whole hours)
  dailyLogs.ts           save (your log for today; edits until the day ends), day (the team on
                         one date), range (one person's logs + missed days, ≤ 62 days),
                         linkableTasks; internal recordMissed (cron, hourly; last 2 days)
  seed.ts                Internal seed mutation (CLI only); prints each new invite's code
  demo.ts                Dev-only: demo:seed / demo:clear (demo data, with the reviews behind
                         tasks in review; a re-run tops up logs and reviews), demo:setRole (make an
                         account admin or member) (CLI only; refuse to run unless the deployment
                         has CADENCE_DEMO=on)
  lib/                   Server helpers: auth (permissions), accounts, settings, activity,
                         validators (enums), errors, constants, dates (EVERY date helper:
                         GMT days, "Fri 14 Nov", "in 3 days"; shared with the app),
                         teams (which team a row is in: inTeam, loadActivePeople),
                         inviteCodes (shared with the app), tasks (task rules), views (shapes
                         sent to the app), extensions (who decides), lateRule (the late rule;
                         shared with the app), reviews (review rules, rollUpFeature)
  tests/                 Vitest + convex-test
  test.setup.ts          Test helpers (never deployed: two dots in the name)
assets/fonts/            Montserrat (5 weights) and Anton (the holo card's wordmark), SIL OFL —
                         licences alongside; loaded in the root layout with expo-font
scripts/                 generate-auth-keys.mjs, generate-route-types.mjs, generate-email-art.mjs, generate-file-pages.mjs,
                         generate-icons.mjs (draws every app icon, the closing ring, into assets/images/)
docs/                    HANDOVER.md (start here), REQUIREMENTS.md (the original spec),
                         FEATURES.md (what's built, in plain language)
```

Aliases: `@/…` → `src/…`, `@convex/…` → `convex/…` (e.g. `@convex/_generated/api`).

## Conventions

**Backend (Convex)** — also read `convex/_generated/ai/guidelines.md` (see bottom of this file).

- **Permissions live in Convex functions, never only in the UI.** The first line of every public
  query/mutation is `requireUser(ctx)` or `requireAccess(ctx, area, level)` from `convex/lib/auth.ts`
  (`releases.newerThan` has no caller to check; `users.me` is the other exception: it uses `getCurrentUser` so it can report a deactivated
  account). Use `requireAssignableUser(ctx, id)` before giving anyone work. Never take a user ID
  argument as proof of identity.
- **Teams** (being built, 29 Dec 2026; `convex/lib/teams.ts`): everyone and everything belongs to one team, and
  nobody sees another's. The team is always the caller's (`user.teamId`), never an argument.
  - Lists read a `by_teamId_and_…` index. Anything looked up by id goes through `inTeam` (or `requireTask`,
    `requireFeature`, `requireAssignableUser`, which take the team), so another team's reads as not there.
  - Every new row, and every `logActivity` entry, says its `teamId`. An email is in one team at most.
  - `teamId` is unset only on rows from before teams; it matches only itself, so the app works before and after
    `teams:moveIn` (and on a super admin). A new public function gets a line in `convex/tests/teams.test.ts`.
  - A team is `setup` (its head hasn't finished), `active`, `paused` or `closing` (`closesAt`). `requireUser`
    refuses unless it's active (`TEAM_NOT_OPEN`); `requireAccount` is for what still works then (your own
    account, the setup). In the app, `(app)/_layout.tsx` shows `TeamSetup` or `TeamClosed` instead.
  - **Head** (`teams.headId`): one per team, always an admin; other admins can't demote, deactivate or reset
    them (`isProtected`). A head's invite (`invites.isHead`) is the super admin's; the team never sees it.
  - **Super admin** (`users.isSuperAdmin`, `requireSuperAdmin`): on no team, ever (`runsCadence`; only the
    head has to be on one), so `requireUser` refuses them. Invited from the CLI (`invites.isSuperAdmin`). Their app is
    `TeamsHome` in place of the tabs. They see each team's people (`users.ofTeam`, `oneOfTeam`) and logs
    (`dailyLogs.range`), and manage anyone but a head (`requirePersonToManage`); not tasks or talks. What they do shows as
    done by Cadence, without their name.
  - A `domain` limits invites to that email domain (`checkDomain`; free mail such as Gmail is refused).
  - Erasing a closed team is the one place records are deleted. A new table must be added there too, and to
    the head's copy if it holds what people wrote (never what's private between two others).
- **What someone can do** (`convex/lib/access.ts`, shared with the app): a level for each part: `work` (see, do,
  edit), `people` (see, invite, manage), `logs` (none, see), `checks` (see, check, time), `rules` (see, edit).
  A role is where they start (`ACCESS_OF_ROLE`); `users.access` keeps only what was set by hand (`users.setAccess`),
  and a new role, or becoming the head, clears it.
  - Server: `requireAccess(ctx, "work", "edit")` first, or `can(user, …)`. App: `useCan("work", "edit")`, `OnlyIf`.
    Never test `role` for permission; it's left only for "an admin's own task" (`adminTaskReviewer`).
  - Nobody gives more than they have, or changes, resets or invites someone who can do more (`isWithin`,
    `assertCanManage`, which leaves logs out: `mayManage`; `invites.list` hides those invites, as a code works like a password). Never your own.
  - `loadDeciders(ctx, teamId, "check" | "time")` says who checks work, or decides more time. Nobody moves their
    own deadline, even with `work: edit`.
  - `logs: none` hides other people's logs in `dailyLogs.day` / `range` and in Activity (`isHidden`, `isVisible`).
- **Roles:** `admin` | `member`; any number of admins. **Titles are free text** — never branch on
  "CEO"/"COO" etc. Team rules (who verifies admin-owned tasks, digest times, the late-extension
  window) live in the `settings` table, described in `convex/lib/settings.ts`.
- **Errors users may see:** `throw appError(code, message)` (`convex/lib/errors.ts`). The app
  shows `message` via `getErrorMessage` (`src/lib/errors.ts`). Plain `Error`s are hidden in prod.
- **Enums:** union-of-literal validators in `convex/lib/validators.ts`, snake_case values; add
  display labels in `src/constants/labels.ts`.
- **Audit:** every mutation that changes data calls `logActivity` (`convex/lib/activity.ts`).
  Deadlines, reviews, verifications and logs are never deleted.
- **Time:** points in time are ms timestamps; calendar dates are `"YYYY-MM-DD"` (GMT). A deadline
  picked as a date is stored as the end of that day in GMT. No `Date.now()` inside queries.
  Count days by GMT calendar day (`calendarDaysBetween`, `relativeDay` in `convex/lib/dates.ts`),
  never by dividing a time difference by 24 hours.
- **Queries:** use indexes (`by_a_and_b` naming), bounded reads (`.take(n)`/pagination), and the
  table-name forms `ctx.db.get("table", id)` / `patch` / `delete`.
- Emails are stored trimmed + lower-case (`normalizeEmail`).
- **Sign-up** needs the invited email **and** its one-time code (`convex/lib/inviteCodes.ts`),
  before the invite's `expiresAt` (`INVITE_DAYS`). Every refusal — no invite, wrong or expired
  code, already registered — shows the same `INVITE_REJECTED_MESSAGE`, so sign-up never reveals
  who is invited. An email that already has an account is refused before Convex Auth sees the
  sign-up (`refuseSignUpForExistingAccounts`, convex/auth.ts): the library would otherwise check
  the password there (with no attempt limit before 0.0.99) and sign the person in on a match.
  It wraps the provider's `options.authorize` (a library internal): re-run convex/tests/auth.test.ts after any
  Convex Auth upgrade. Codes are cleared once used and never written to the activity log; never
  set `AUTH_LOG_LEVEL=DEBUG` on prod (the library would log the sign-up profile, code included).
  Deactivating someone ends every session they had (newest first; the rest by
  `users.finishSigningOut`). The team time zone can't be changed from the app (dates are GMT).
- **Password reset:** the person asks for an email (`passwords.requestReset`), or an admin issues a one-time code
  (`passwords.issueResetCode`: not for themselves, a deactivated person, or someone who never
  signed up); only its SHA-256 is stored (`passwordResets`), one live code per person from an admin and one by email, valid
  `RESET_CODE.hours` (24) with `RESET_CODE.attempts` (5) wrong tries. `resetWithCode` is the one
  public function besides sign-in with no caller to check (the code is the proof): it counts a
  wrong try in `useResetCode` by returning null rather than throwing (a throw would roll the
  count back), refuses every failure with the same `RESET_REJECTED_MESSAGE`, sets the password
  with Convex Auth's `modifyAccountCredentials` (which skips `validatePasswordRequirements`, so
  the length is checked here) and ends every session (`revokeUserSessions`). Activity entries
  (`user.password_reset_issued`, `user.password_reset`) never hold the code and only admins see
  them (`activity.feed`). CLI fallback: `passwords:newResetCode`.
  The repos are public: never commit secrets, real emails or deployment names/URLs.
- **Ids from URLs:** queries that take an id from a route (`tasks.get`, `features.get`) accept
  `v.string()` and use `ctx.db.normalizeId`, returning null for a bad id instead of throwing.
- **Tasks:** `kind` (code/design/content/operations/other); code tasks need a peer reviewer who
  isn't the owner. Proposals (`status: "proposed"`) have no owner/deadline until an admin approves
  them (→ `"todo"`, `originalDeadline` set) or declines them (→ `"declined"` + `declineReason`,
  kept, never on the board). All task-plan rules live in `validateTaskPlan` (`convex/lib/tasks.ts`):
  active owner/reviewer, ≥1 acceptance criterion, deadline not past and ≤ the feature's. A
  feature's deadline can't move before its latest task deadline. Shipped features take no new work.
  `tasks.update` also refuses: a plan change while the task is in peer review, submitted or
  verified (`isPlanLocked`, `convex/lib/validators.ts`, shared with the app), and any deadline
  change on a task an admin owns (before or after the edit): that's for requests for more time.
  A started task (`hasStarted`: past to do, any progress, or overdue) moved later needs
  `deadlineChangeType` and gets `isLateExtension`, like an approved extension; earlier, or while
  still planning, is free.
- **A task for several people** (the team's call, 31 Dec 2026): a task each, never one with several owners.
  `tasks.create` and `approveProposal` take `alsoFor` (each other person, with their code reviewer);
  `validateTaskPlans` checks everyone before anything is written, at most `MAX_TASK_PEOPLE`. An approved idea stays
  with whoever had it, if it's for them. The tasks aren't linked afterwards, except through a talk's point
  (`talkPoints.taskIds`; `taskId` moves on to one that isn't done, and the point is done once they all are).
  A reviewer of several gets one push (`pushNewCopies`).
- **Progress (Phase 4):** only a task's owner posts updates (`tasks.postUpdate`): status between
  to do / in progress / blocked (blocked needs a note), progress 0–100, while the task is in their
  hands (`isOwnerWorking`: those three + changes requested). **Extensions:** the owner asks
  (one pending at a time, a later date, a reason, scope change / other); admins decide, but on an
  admin-owned task the admin task reviewer does, or the other admins when the reviewer can't
  (none set, deactivated, or it's their own task), and nobody decides their own (`loadDeciders`,
  `convex/lib/extensions.ts`); asking is refused when nobody could decide (`hasDecider`). Approving needs the request to come from the current owner, the task in their
  hands and the feature unshipped; it moves the deadline (the original is kept), moves the
  feature's too if the date is later, clears `overdueSince` and applies `isLateExtension` with the
  window saved on the request (`convex/lib/lateRule.ts`; `countsAsLate` never goes back to
  false). A change of owner closes any waiting request (status `withdrawn`). Members never see
  the email of a person a setting names before they joined (`hidePendingEmail`).
- **Talks:** `convex/talks.ts` (`talks`, `talkPoints`, `talkMentions`). Anyone writes a talk down (today or
  earlier) and settles a point; each point is for one person or everyone (`forUserId` unset). Status: `open`,
  `task` (made with `tasks.create` / `tasks.propose` and `talkPointId`), `done` (that task was verified),
  `decided` or `dropped` (both need a note; `reopen` brings them back). `movePointsOfTask` keeps points in
  step with their task: verified → done, proposal declined → open again. `talkMentions` holds every talk a
  point came up in. Nothing is deleted. A person named in a talk gets one push, and their open points count
  in the morning digest. Later features (a transcript, a summary) should add points to these same tables.
- **Feedback** (`convex/feedback.ts`, `lib/feedback.ts`; 31 Dec 2026): a problem or a suggestion to people on
  the team (up to `MAX_FEEDBACK_PEOPLE`), or to whoever runs Cadence (`forUserIds` unset). Several get it
  `together` (one row, everyone in it) or each on their own: a row each, and never say in one who else was asked.
  `feedbackPeople` holds each person's copy of `lastAt`, for their list. **Private to those in it** (`canRead`), admins
  included: its activity entries carry `after.onlyFor` (`{ [userId]: true }`), which `isHidden` / `isVisible` honour, and the head's
  copy leaves out what isn't the head's. All reply (`feedbackReplies`) and react (one each, `REACTIONS`). A super
  admin reads and answers through `requireReader`, shown as Cadence. What's new is `lastAt` after
  `activitySeen.feedbackSeenAt` by someone else; those entries don't count towards the bell.
- **Deleting your account** (`convex/accountDelete.ts`, `lib/accountDelete.ts`; 31 Dec 2026): `users.deletesAt` is
  `DELETE_WORKING_DAYS` (14, Monday to Friday, no public holidays) away; until then the person is inactive but
  `canSignIn`, and the app shows `AccountLeaving` (Keep my account → `cancel`). Then `erasedAt` is set and the
  name, email, picture and log details go (`scrubMentions` takes them out of the team's other entries, and the admin
  task reviewer rule is cleared if it named them); the row stays as `DELETED_NAME`, so their work still has an owner.
  Refused for a head, the only admin and the only super admin. Admins can't bring one back.
- **Several reviewers** (`convex/lib/reviewers.ts`; 31 Dec 2026): `tasks.peerReviewerId` is the first,
  `tasks.alsoReviewerIds` the rest (each also a `taskReviewers` row, so "what do I review" uses an index; keep
  them in step with `saveOtherReviewers`). Any one's decision counts. Always ask `reviewersOf` / `isReviewer`,
  never compare `peerReviewerId`. There's no "Everyone" for reviewers, on purpose.
- **Your account** (`convex/account.ts`): everything acts on the caller. `update` (name, title, a line about
  you; never the email), `setPicture` / `removePicture` (Convex file storage, `users.pictureId`: JPEG, PNG or
  WebP up to 8 MB; the old file is deleted), `setPush`, `myData`, `reportProblem` (only for
  builds from before Feedback). `passwords.change` checks the current password (with sign-in's limit on wrong tries) and, like
  `passwords.signOutElsewhere`, ends every session but this one; only admins see those entries. Every push names
  its `kind` (`pushKindValidator`) and `queuePush` skips people who turned that kind off (`users.mutedPushes`);
  the choice is personal, so it writes no activity entry.
- **Emails** (the team's call, 29 Dec 2026; it replaces the earlier "no email"): an invite, confirm your
  email, reset your password, your password was changed, your team is paused or closing (its head). A mutation queues one with `convex/lib/email.ts`;
  `convex/emails.ts` sends it through Resend (plain `fetch`, no package) from the name "Cadence";
  `lib/emailTemplates.ts` writes them in one design. They need `RESEND_API_KEY` and `RESEND_FROM_EMAIL`
  on the **deployment** (`convex env set`; Convex doesn't read `.env.local`); without both nothing is sent
  and admins share codes by hand (`emailIsOn`).
  - A button opens `/join`, `/confirm` or `/reset` (`convex/http.ts`, `lib/openAppPage.ts`), a page that opens
    `cadence://<screen>?email=…&code=…` (`useEmailLink`). What it carries sits after the link's `#`, so no server
    sees it. Expo Go can't open `cadence://` links: there, type the code.
  - Codes are made as the email is sent, kept only as hashes (invite codes aside: admins see those), and never
    put in a scheduled job. `EMAILED_CODE`: 24 hours, 5 wrong tries. `EMAIL_LIMITS`: one a minute, 5 a day.
  - **Confirmed** is `users.emailVerificationTime`. Joining from the email's button sets it (its secret
    `proof`; admins never see it); joining with a typed code doesn't, so `account.confirmEmail` does. Reset
    emails go only to confirmed addresses, and `passwords.requestReset` answers the same either way.
  - Pictures: `scripts/generate-email-art.mjs` draws them into `lib/emailArt.ts`, served at `/email/<name>.png`.
    The logo comes from the team's Cloudinary: white on the blue row, blue on the grey footer.
- **Finish your profile:** `createUserFromInvite` sets `users.needsProfile`; while it's set, the
  signed-in layout shows `FinishProfile` instead of the app, until `account.finishProfile` clears it. It needs a picture
  (`requirePicture`, `convex/lib/profile.ts`; the head's `myTeam.saveProfile` too), so there is no Skip. People who joined before it existed never see it.
- **Daily logs (Phase 5):** one per person per GMT day (`dailyLogs`), written for **today only**
  (the app sends the date it shows; an ended day is refused as locked) and only your own. Edits
  until the day ends (at most `DAILY_LOG_LIMITS.edits` = 50 edits: each is an activity entry),
  then locked; never deleted. Weekdays: `done` required, `next`, `blockers`, up to 20 linked
  tasks (`canLink`: live tasks you own or peer-review, verified ones included; a log keeps tasks
  it already links). `linkableTasks({ date })` offers open ones plus those verified that day.
  Weekends: one line, no tasks, never missed. `recordMissed` (cron, hourly at :10) checks the
  last `MISSED_LOOKBACK_DAYS` (2) ended weekdays and writes a `missedDays` row and a
  `dailyLog.missed` activity entry (no actor) for each person with no log, skipping their join day
  and any day they were deactivated for (spans read from the `user.deactivated`/`reactivated`
  activity entries); it never records a day twice, so a missed run is made up. A missed day can
  never be logged afterwards. Limits: `DAILY_LOG_LIMITS` (`convex/lib/constants.ts`); weekday
  maths: `isWeekendDate`, `addDays` (`convex/lib/dates.ts`).
- **Peer review & verification (Phase 6):** each request is a `verifications` row (stage
  `peer_review` or `verification`), pending until decided or taken back (`withdrawnAt`); one
  pending per task. The owner asks (from to do / in progress / changes requested, never blocked):
  a code task goes to its peer reviewer, who approves (→ in progress) or sends it back with a
  reason (→ changes requested); the owner then submits any task with a note (required) and a link
  (`cleanProofUrl`: parsed with `URL`, http(s) only, no user name/password, no spaces or hidden
  characters, stored as `URL.href` so a look-alike host shows as punycode; the app re-checks the
  scheme before opening; **links only**, no screenshots, the project lead's call 14 Nov), which
  sets progress to 100% (the button isn't held back until 100%; changes asked for leave the
  progress alone; the project lead's call 14 Nov). A code
  task needs a peer approval since changes were last asked for (`hasCurrentPeerApproval`, by
  request order), given by its **current** peer reviewer on a request from its **current** owner
  (a new owner or reviewer means a new review), so a verifier's changes send it back through peer
  review. Verifiers = `loadDeciders` (the extensions rule); verify needs every criterion ticked
  (`criteriaMet`, stored with a copy of the criteria as they were, `criteria`, since the plan can
  change once sent back) and sets progress 100 + `verifiedAt`, and closes a request for more time
  still waiting (status withdrawn); changes need a reason. Submitting is refused when nobody could
  verify. The owner can `withdraw` a pending request (→ in progress), at most
  `REVIEW_LIMITS.takeBacksPerTask` (50) times per task (`takeBacksLeft`; asking is never refused,
  so a task can always reach a decision); an admin can too when a pending peer review's reviewer
  has been deactivated (`canTakeBack`: the way out, since the plan is locked while in review;
  asking is refused, and `canAskPeerReview` is false, while the reviewer is deactivated). A task's
  reviews are read newest first (`loadReviews`, `by_taskId`, the newest `readWindow`); `waiting`
  reads only real pending rows (`by_stage_and_decision_and_withdrawnAt`). Once a task has had a
  review request, the admin who owns it (or is taking it on) can't change its kind, peer reviewer
  or criteria in `tasks.update` (another admin can; the owner may replace a deactivated
  reviewer). **Feature stages roll up** (`rollUpFeature`, called
  after every task status change, its entry tagged with that task): Planned → In progress when a
  live task starts; → Internal testing when all are verified; back if not; Shipped only by
  `features.markShipped` (admin, from Internal testing, once no proposal waits on the feature; it
  rolls the stage up first, so a stale saved stage can't ship unverified work).
  `features:rollUpStages` (CLI) brings older features in line, once per deployment.
- **Pushes (Phase 7):** a mutation queues them with `queuePush` (convex/lib/push.ts) after its
  change; `push.send` delivers them after the mutation commits, so a failed change sends
  nothing. Only active people with a phone (`users.pushToken`, one per person; a token moves to
  whoever registered it last; cleared on sign-out and deactivation) get one, never the person who
  caused it. The moments (the project lead's list): a task's new owner and new peer reviewer
  (`pushNewPeople`: create, update, approveProposal); peer review requested; code approved or
  sent back; ready to verify (to `decidersOf`: the verifiers); verified or changes asked for; a
  request for more time (to its deciders) and its decision; a new proposal (to admins) and its
  decision. Silent: a request taken back or closed by Cadence. **Scheduled** (`digest.hourly`, a
  minute past each hour): the morning digest at its hour (due in 48 h and overdue, only tasks in the
  owner's hands; everything waiting on them; on weekdays a missing last-weekday log, Monday →
  Friday; nothing to say, nothing sent) and the weekday log reminder at its (no log today; not
  on the join day). Each carries `url` (`/tasks/<id>`, `/my-tasks`, `/logs/write`),
  which the app opens when it's tapped. Saving a token writes no activity entry (device
  plumbing, not team data); nor does `activity.markSeen` (a personal bookmark). The phone needs the EAS project id (`extra.eas.projectId`) to get a
  token; without it nothing registers. iOS first.
- **Activity entries about a task carry `taskId`** (its changes, comments, extension requests,
  a feature moved by its extension), which is how `activity.forTask` finds them. Comments are
  read from the activity log, not the `comments` table.

**App**

- **Theme:** Settings → Theme is System (the phone's), Light or Dark, remembered on the device
  (`src/lib/theme-preference.ts`: `chooseTheme`, `applySavedTheme` at start-up, `useThemeChoice`).
  It goes through Uniwind (`Uniwind.setTheme`), so read the current theme with `useUniwind()` /
  `usePageColors().scheme`, never React Native's `useColorScheme` (that's the phone, and on web it
  ignores the switch).
- **One colour scheme, by role** (the team's call, 28 Dec, after Airbnb): the app is black, grey and
  the page's colour. The brand blue `#3221FC` (`primary`) is only for the Board's "due" top (the week), the
  open tab, your own picture on Profile and a page's one main button (`PillButton`). Chips, rings, bars,
  ticks, counts and people's circles are `c.text` / `c.panelHigh`; `danger` is only for late, blocked,
  errors and the "something new" dot. Roles are defined once, in `src/global.css` (`usePageColors()` in
  code); ESLint refuses a hex outside the theme files. Traps: HeroUI calls our primary `accent` and our
  secondary `default` (mapped in global.css), so our own accent is the class `highlight`;
  `colors.primary` (theme.ts), for places outside React, must match `--primary`.
- **Every page is a `Page`** (`ui/page.tsx`; `DetailPage` for a pushed page, `Screen` for a tab or, with
  `isForm`, a modal form): an empty bar, then a big title that scrolls with the page. Once it's gone, a
  small one takes its place in the bar over a faint line: centred beside a back button (WhatsApp), top
  left on a tab (Airbnb). The main button is the `footer`; an edit or filter button is the `action`.
  Pages are built from `Section`, `Fact`, `LineList` (a few rows, then "See all") and `LongText`; forms
  from `Field` (a question, the answer, a line). Never draw a page's own header.
- **The phone's status bar** is `ui/status-bar.tsx`, never `expo-status-bar` itself: an installed iPhone app takes its colour
  from the page (`statusBarStyle` on the root Stack) and ignores the other, though Expo Go shows both as right.
- **Notifications:** the bell on Profile opens Activity. While there's something you haven't seen
  (`useUnseen`), it and the Profile tab carry a red dot (`NewDot`). Nowhere else has a bell.
  Profile's Feedback row has its own (`useUnseenFeedback`, with "2 new"), which the Profile tab's dot includes. The Tasks tab carries the
  same dot while something waits for your answer (`useToCheck`).
- **One place for each thing:** a page is reached from one menu, not several (People from Profile and My team's menu, Team rules from that menu). A day on the
  Board's week opens that day (`board/<YYYY-MM-DD>`), its title the whole week. Tasks has three parts
  (`ui/tabs.tsx`): Mine (Late, This week, Later, Done), To check, Ideas. Someone on the team is a page
  (`settings/people/[userId]`), inviting is a `Sheet` (`invite-sheet.tsx`), and an admin's + on the
  Board asks: a task or a feature. To open a form from a `PopupMenu`, pass it to `close(...)`.
- **Answers live in Tasks, To check** (`useToCheck`): there is no Admin tab. A row opens the
  `AnswerSheet` (yes, or no with a reason) over the list, with the same decision hooks as the task's
  page. Admins also get new ideas and features ready to go live there. Logs: pick a day (`DayStrip`),
  a row opens the whole log (`LogSheet`).
- **Talks** (the third tab, `components/talks/`): what the team talked about, point by point, and what became of each. Points
  not done come first ("Bring up next time"), then the talks. A point opens the `PointSheet`: make it a
  task, write down what was decided, or drop it with a reason; one that is a task opens the task.
- **Talks has two parts,** Chats and Meeting notes, switched by a menu at its top left (`Page`'s `menu`), not tabs:
  the team's call, 31 Dec 2026.
- **Chats** (Talks → Chats, `components/chat/`, `app/(app)/chats/`; server: `convex/chats.ts`, `stream.ts`,
  `lib/chats.ts`, `lib/stream.ts`; 31 Dec 2026), after WhatsApp, on **Stream** (getstream.io, free plan) through its plain
  `stream-chat` client, with screens of our own. **Calls aren't built** (the buttons say coming soon): they need a native
  package, so ask first.
  - **Convex says who is in a chat; Stream holds what's written in it.** A Stream channel's id is `chats._id`, a user's is
    `users._id`: no name, email or picture is ever sent there. Phones can't change who is in one (`MEMBER_GRANTS`); only
    the server does. `STREAM_API_KEY` / `STREAM_API_SECRET` are on the Convex deployment only; without them the app says
    chats aren't ready. Each deployment sets its own Stream app up at the first connect (raise `SETUP_VERSION` when
    `setUp` changes). AI moderation is off: it costs money and reads what people write, so only if the team asks.
  - In the app: `ChatConnection` (connection.ts) keeps the connection, a `ChatFeed` (feed.ts) each chat or thread; screens
    use the hooks in `chats.ts`, never Stream itself. `ChatRoom` (room.tsx) is a chat and a thread alike, with a frame of
    its own, not `Page`: it's a list upside down. Sending passes `status: "sending"`: without it a failure looks sent.
  - **Nothing of a chat can be captured** (`useNoCapture`, lib/no-capture.ts; the team's call, 31 Dec 2026): screenshots and
    screen recording are off in the list, chats and threads. Any new page showing what's written needs it too. For the same
    reason there's no copy or share on a message, and a push says only the chat's name and "New message" (`pushMessage`).
  - The team's own chat goes by `"team"` (`TEAM_CHAT`) and becomes a row the first time it's used; everyone is in it, and
    only the head changes its name and picture. Groups: `people: manage` makes them. Each has one admin (`adminOf`): who
    made it, or, once they can't be, whoever has been in it longest, someone who can make groups first. Only they change it
    and who is in it (`requireEditable`), not the head. Holding a person down is where that is.
  - **Cadence's welcome** (`welcome.ts`; `users.welcomedAt`, set by `chats.welcome` as the team's chat first opens) is each
    person's own and has their name in it, so the app adds it and Stream never holds it. Its words change there, for everyone.
  - **One-to-one chats aren't offered yet** (the team's call, 31 Dec 2026): everything is a group, so no Groups filter
    either. `chats.direct` and `withId` are ready for when they are.
  - Whoever is added reads from then on (`since`): Stream hides what's older, and the app hides it in quotes
    (`ChatRoom`). Taken out or deactivated (`leaveGroups`), they read none of it again unless added back.
  - Your own message: change it for `CHAT_LIMITS.editMinutes`, delete it for `deleteMinutes` (its words and files go).
  - Messages and muting write no activity entry. Making or changing a group does, with `after.onlyFor`. The head's copy has
    the team's chat and only the groups they're in.
  - `chatMessages` and `chatSeen` hold what was written before Stream; nothing reads or writes them in the app.
  - **A file opens inside Cadence** (`FileView`, file-view.tsx; the team's call, 31 Dec 2026), never through `Linking`: photos in
    `PhotoView`, text as `Text`, PDFs drawn by pdf.js (`pdf-page.ts`), Word by docx-preview and Excel by a reader of ours
    (`office-page.ts`, from scripts/file-pages/office.js; npm's `xlsx` has unfixed advisories, so not that), both pages made by
    scripts/generate-file-pages.mjs; video and sound in `player-page.ts`; PowerPoint, .doc and .xls by the iPhone's own web view
    (Android has none, so it says so). The app reads a file itself and hands it over: those pages have no way to the internet, and no web view may open anything else.
  - No coloured edge down the side of a quote or a card: the team finds it looks machine-made.
- **Tabs:** Board, Tasks, Talks, Logs, Profile (last). Settings is a row on Profile
  (`settings/index.tsx`). A choice from a list is a `PopupMenu` (`ui/popup-menu.tsx`); rows are `ListRow`. What opens says so: a row ends in ›, and Profile's My logs and Team cards have ↗ (`Card`'s `hasArrow`).
- **Settings** is a list of topics (`settings/index.tsx`), after WhatsApp: you, Notifications, Theme, Privacy and
  security, Data and storage, Help, About. Rows are `SettingRow` / `SwitchRow`
  (`components/settings/setting-row.tsx`). Account: tap a line to change it (`account-sheets.tsx`).
- **Pictures:** `Avatar` finds its person's picture itself (`people/pictures.tsx`, by name; two people with the
  same name keep initials), so a list never has to carry one. Photos are chosen with `expo-image-picker` and sent
  by `lib/upload-file.ts`.
- **Themes:** every colour that changes with the theme is a HeroUI variable in `src/global.css`
  (light `#FEFAF3` page / black text; dark black page / `#FEFAF3` text; plain hex only). Use
  classes (`bg-background`, `text-muted`, `bg-surface`) or, for inline styles,
  `usePageColors()` (`src/components/ui/theme.ts`). Never hard-code page black/white. Sticker
  colours (Board tiles, status pills, pastel cards, the holo card) stay the same in both themes,
  with ink that passes 4.5:1 on them.
- Tab screens use `Screen` (safe area, scroll, max width); lists of
  tasks use the shared `TaskRow`; section headings `SectionTitle`; buttons on bespoke screens
  `PillButton` (`primary` / `secondary`).
- Never import `convex/auth.ts`, `@convex-dev/auth/server` or other server-only modules into
  `src/` — Metro can't bundle them. Shared constants go in `convex/lib/constants.ts`.
- Read env vars as `process.env.EXPO_PUBLIC_…` (dot notation). No secrets in `EXPO_PUBLIC_*`.
- **Worklets** (`"worklet"` functions for Reanimated/Skia): define each one _before_ any worklet
  that calls it. The worklets Babel plugin turns them into `const`s that capture dependencies
  when defined, so a forward reference crashes at load ("Cannot access … before
  initialization").
- Animations must respect Reduce Motion (`useReducedMotion()` on native,
  `prefers-reduced-motion` on web).
- Don't call `Date.now()` during render (React Compiler lint rule): use `useNow()`
  (`src/lib/use-now.ts`), which also re-renders each minute so "Overdue" labels stay current.
- **Errors:** `src/app/(app)/_layout.tsx` exports an `ErrorBoundary` ("Something went
  wrong" with Try again / Back to the Board) and anchors the stack on `(tabs)`, so pages opened
  straight from a link or a web refresh still have somewhere to go back to. After a save, forms
  go back if they can, else replace with the page they edited.
- Navigate with typed hrefs, e.g. `router.push({ pathname: "/tasks/[taskId]", params: { taskId } })`.
  Route types live in `.expo/types/router.d.ts`; **on Windows the dev server's watcher writes
  them wrong for files added while it runs** — `bun run typegen` (or a dev-server restart) fixes
  them, and `bun run typecheck` runs it first.
- **Choosing** in a form is a select list, never pills: `OptionPicker` (one) or `MultiPicker` (several),
  a field that opens `SelectList` rows in a `Sheet`. Inside a Sheet, put the `SelectList` straight in it.
- **Buttons** have two heights (`button`, constants/theme.ts): 52 full width (`PillButton`, `SaveButton`,
  `SeeAll`), 44 round or small (`RoundButton`, `LinkButton`, the filter). A + is always filled with the text
  colour (`RoundButton` does it for `symbols.add`), so it turns with the theme; on the Board's blue it is off-white. Never HeroUI's `Button`.
- **Several accounts** (`src/lib/accounts.ts`): each signed-in account keeps its tokens under its own `slot`;
  the root layout's `ConvexAuthProvider` has `key` = slot + run, so a switch builds the app again.
  `switchAccount` asks the server for new tokens first; none → that account's password page. The button
  (`SwitchAccount`) is a `Page`'s `floating`.
- **A new day** (`src/lib/fresh-start.ts`): the first time the app is active on a new day (the phone's clock) `run`
  goes up and everything is built again. Not when a link or push opened it, nor while a form has changes
  (`useUnsavedGuard` calls `keepOpen`). The navigator keeps its pages when rebuilt, so `goToStart` resets it.
- **The opening** (`components/opening.tsx`) plays over the loading app, with the welcome page's dots; the splash
  picture is the one dot it starts from. It leaves once no `LoadingScreen` is up.
- **An empty page** is an `EmptyState` with `fillsPage` and a picture from `empty-art.ts` (the one place outside the
  roles above that has a touch of blue); its button is the page's `footer`, with
  `isEmpty` on the page (no line over it; as wide as every other button). A part of a page says it in a line.
- **Red words** (`isDanger`) are for Log out and Delete account; what deleting means is said in its card.
- **Pop-ups are of two kinds** (the team's call, 29 Dec). **A yes or no** ("Log out?", "Take it back?",
  "Deactivate?") is a `ConfirmDialog`: a small card in the middle, with "Not now". **Choosing or filling
  in** is a `Sheet` from the bottom, always headed by `SheetHeader`. Mount either to open it.
  Never both at once, and iOS won't open one in the moment another closes: act in `onClose`, after
  `setTimeout(…, 60)` (see `ActionSheet`). In a Sheet, scrolling content goes in `SheetScrollView`, a
  dragged control in `SheetNoSwipe`; close with `useSheet().close`, lock with `setLocked(busy)`.
- **Loading:** a page keeps its title and shows bones in the shape of what's coming (`ListSkeleton`,
  `DetailSkeleton`, `FormSkeleton`, `PageLoading`), never a bare spinner. Every `Page` pulls to refresh;
  one with nothing from the server passes `canRefresh={false}`.
- **Words:** idea (not proposal), checked / done (not verified), code review (not peer review), "Done
  when" (not acceptance criteria), "Send to be checked" (not submit), "Take it back" (not withdraw),
  morning summary (not digest). The code keeps its old names; people never see them.
- **Navigation motion:** pushed pages keep the native push and swipe back (from anywhere on iOS
  26); form modals are native iOS sheets (swipe down; `useUnsavedGuard` blocks the swipe and
  asks when there are changes); signing in/out cross-fades (root stack `animation: "fade"`);
  tabs shift (`animation: "shift"`, none with Reduce Motion). Web stacks don't animate.
- **Forms** (modals): `HeaderCancel` (an ✕, the project lead's choice 14 Nov) top left; `useUnsavedGuard(initial, values)` asks before
  discarding changes (Expo Router's `usePreventRemove`; call `markSaving()` before saving);
  errors show above the save button.
- **Feedback:** every save that succeeds confirms it with `useToast()` ("Update posted",
  "Request approved…"; short, past tense, no "successfully"). Errors stay where they can be
  fixed (the form, the card). Inside a Sheet, call it once the save is done: on iOS the closing
  card sits above the toast. A date field inside a Sheet uses `DateField inline` (a sheet opened
  from a sheet sits badly on iOS).
- **Signing in never gets stuck** (`src/lib/convex.ts`): `convex.setAuth` is wrapped to ask for a new token until it
  answers, since Convex keeps its connection closed if that throws once. Never return null there for a failed
  request: null means signed out.
- **Files:** anything new that keeps an uploaded file must be added to `isFileInUse` (`convex/lib/files.ts`), or
  `strayFiles` deletes it a day later. A photo's type comes from `photoType`, never the picker's `mimeType`.
- **Offline:** Convex holds a mutation or action made offline until the connection is back, so it
  never fails, it spins. `SaveSheet` and `useSheetActions` (ActionSheet, person card) refuse a
  save while `useIsOffline()` with `OFFLINE_SAVE_MESSAGE`, and never lock a sheet offline; an
  action that needs no server (Share, Copy) sets `local: true`. Sign out does the same. Offline at
  start-up the splash gives way to `LoadingScreen` ("Waiting for a connection"); a page's
  `PageLoading` takes `onBack` so it keeps a way out. Every query's `undefined` is a loading
  state, and a page with several queries waits for all of them (no sections popping in).
- **Errors read aloud:** a form or card that shows an error also calls `useAnnounce(error)`
  (VoiceOver; `accessibilityLiveRegion` is Android-only), the auth screens included.
- **A feature's progress** is `featureProgress` (`board-stats.ts`): the average of its live tasks'
  progress (checked = 100), shown as at most 99% until every one is checked.
- Prettier formats; ESLint (Expo + Convex + Prettier rules) must pass.

## Definition of done (before every commit)

After every milestone, sprint, phase or batch of fixes, run a **strict full audit of the whole
system** (not just the changed files), then commit only if all of it is clean. If anything fails
or conflicts, don't commit: report it, fix it or ask. Claude Code pushes only when asked (see
Workflow).

1. **Checks:** `bun run typecheck` (route types, app, backend), `bun run lint`,
   `bunx prettier --check .`, `bun run test`, `bunx expo-doctor`, and production builds:
   `bunx expo export --platform ios` and `--platform android` (to a temp folder). When
   `expo-doctor` only reports newly published package versions, agree the update with the team;
   that alone doesn't block a commit (docs/HANDOVER.md → Package health).
2. **Dependencies:** `bun audit`: no new critical/high advisories in what ships in the app.
3. **Secrets:** scan the diff for keys, tokens, real email addresses and deployment names/URLs
   (the repos are public).
4. **Shaders:** if a Skia shader changed, compile it with CanvasKit (`node_modules/canvaskit-wasm`).
5. **Review the diff:** every public Convex function checks the caller first; data changes call
   `logActivity`; no page colours hard-coded (theme tokens / `usePageColors`); Reduce Motion and
   accessibility labels kept.
6. **Docs in step:** `docs/FEATURES.md` and this file; until version 1 is out, also
   `docs/HANDOVER.md` and the README's status line when what's left changes.
7. **No conflicts:** `git merge-tree --write-tree <remote>/main HEAD` exits 0 (merges cleanly),
   where `<remote>` is the team's repo (Workflow → Repos).
8. **Report honestly:** what was verified, and what only an iPhone can confirm.

At the end of a phase, also run a full audit (backend, app code, navigation and UX, security) and
write the findings up before moving on, as for Phases 3 to 6 (their write-ups are in the project
lead's "System audit" doc).

## Workflow

- **Repos:** Cadence lives in the team's repo, `github.com/xolace-official/xolace_internal` (the
  team's call, 29 Dec 2026). Push there only, never force (Claude Code: only when asked). In a fresh
  clone it is `origin`; in a clone of the project lead's old repo it has to be added as another
  remote, so check `git remote -v` before pushing. The old repo keeps the earlier phase branches
  as history. The repos are public (see Definition of done, step 3).
- **Convex:** each person gets their own dev deployment; the team's shared data so far is on the
  project lead's (docs/HANDOVER.md → Convex deployments). Production is live
  (29 Dec 2026) and is for TestFlight builds only; it has its own accounts.
- **Branches:** one per phase, `cadence-phase-N`, cut from `main`. A screen or a batch of fixes
  gets its own branch on top (`cadence-phase-N-<screen>screen`, `-fixes`, `-audit`), folded back
  into the phase branch when done. A ticked phase goes into `main`.
- **Packages:** bun, and `bunx expo install` for Expo and React Native packages. No new package
  without the team agreeing to it: new work fits the packages already in use.
- **Ask, don't guess:** anything that changes what people see or how the rules work goes to the
  team first. Plan a phase and agree it before building.
- **New screens:** show the team clickable options (an artifact, never picture files), build the one
  they pick, and keep it like the rest of the kit.
- **Phases end with a walkthrough** on a phone by an admin and a member; then the phase
  is ticked below and in FEATURES.md.

## How to run

**First-time setup**

1. `bun install`
2. `bunx convex dev` → log in, create/select the project. On a project that already exists this
   makes **your own** dev deployment, empty (pick a cloud one: the iPhone can't reach a local
   one), so steps 3 to 5 apply to it. Writes `.env.local` (`CONVEX_DEPLOYMENT`,
   `EXPO_PUBLIC_CONVEX_URL`). Leave it running.
3. Auth signing keys (once per deployment): `node scripts/generate-auth-keys.mjs` then
   `bunx convex env set JWT_PRIVATE_KEY --from-file .auth-keys/jwt_private_key.txt` and
   `bunx convex env set JWKS --from-file .auth-keys/jwks.json`, then delete `.auth-keys/`.
   Add `--prod` for production.
4. Seed invites + default settings (PowerShell; args are JSON5 so single quotes work):
   ```
   bunx convex run seed:run "{invites:[{email:'coo@example.com',title:'COO',role:'admin'},{email:'ceo@example.com',title:'CEO',role:'member'}], adminTaskReviewerEmail:'ceo@example.com'}"
   ```
   Safe to re-run; existing users/invites/settings are skipped. The result lists each new
   invite's **one-time code**: send each person theirs (codes expire after 14 days). A pending
   invite without a code (made before codes existed), or a lost/expired code:
   `bunx convex run invites:newCode "{email:'coo@example.com'}"`, or New code on Settings → People.
   A forgotten password when no admin can sign in to issue a reset code:
   `bunx convex run passwords:newResetCode "{email:'coo@example.com'}"` (prints a one-time code
   for Forgot password? on the sign-in screen; otherwise an admin uses Reset password on People).
5. Optional, **dev only**: demo data so the Board has something to show. Switch it on for the
   dev deployment once: `bunx convex env set CADENCE_DEMO on` (never on prod; without it the
   three demo commands refuse). Then `bunx convex run demo:seed` (3 demo people with `@demo.cadence.test`
   emails and no login, 3 features titled "Demo: …", 12 tasks across every status, spread over
   real users too) and `bunx convex run demo:clear` to remove it (only features a demo person
   created; the activity log is kept; it refuses while no real account is an active admin, or
   while real work or the reviewer rule points at a demo person). To try the app as an admin or a member:
   `bunx convex run demo:setRole "{email:'you@example.com',role:'admin'}"` (and back with
   `role:'member'`).
6. Once on a deployment whose features predate Phase 6: `bunx convex run features:rollUpStages`
   (moves each unshipped feature to the stage its tasks are at; before Phase 6 nothing moved a
   feature on). Safe to re-run. A fresh deployment doesn't need it.
7. Once on a deployment from before teams: `bunx convex run teams:moveIn "{name:'Xolace'}"` (makes the
   first team and puts everyone and everything into it). Safe to re-run. On a fresh one the seed makes the
   team: add `team:'…'` to its arguments to name it. Then say who runs Cadence:
   `bunx convex run teams:inviteSuperAdmin "{email:'you@example.com',name:'Your Name'}"` emails them a code to join
   with (their own account, on no team; run it again for a new code). `teams:removeSuperAdmin` takes it away.

**Daily**

- `bun run convex` — Convex dev server (pushes `convex/` on save, regenerates `_generated`).
- `bun start` — Expo dev server.
- iOS: Cadence was built on Windows, with no iOS Simulator. Use Expo Go (App Store, SDK 58) on
  an iPhone on the same Wi-Fi: sign in to the **same Expo account** in Expo Go and in the CLI.
  On Windows, `expo login`'s browser flow crashes (its `start` command splits the URL at `&`),
  so use `bunx expo login --no-browser`. If the phone can't connect, `bunx expo start --tunnel`.
  Pushes can't be tried until the EAS project exists (see Production).
- If Expo Go on the iPhone reports a missing native module (`ExpoAsset`, `ExponentConstants`),
  restart Expo Go, or reinstall it: it's the app, not the code.
- `bun run test` (Vitest + convex-test), `bun run lint`, `bun run typecheck`, `bun run format`.

**Production** (the server was set up 29 Dec 2026, step 1; the iPhone build is still to do; the project lead's plan, 14 Nov: a **fresh** deployment the team
signs up to again, with new invites; dev stays the playground). Check each step against the
Convex and EAS docs as you go: only step 1 has been run (its first person was invited with `teams:inviteSuperAdmin --prod`, not the seed).

1. **Convex:** `bunx convex deploy` pushes `convex/` to the project's production deployment
   (with `.env.local` pointing at dev, that's its default target; it asks first). New signing
   keys, never dev's: `node scripts/generate-auth-keys.mjs`, then
   `bunx convex env set --prod JWT_PRIVATE_KEY --from-file .auth-keys/jwt_private_key.txt` and
   `bunx convex env set --prod JWKS --from-file .auth-keys/jwks.json`, then delete `.auth-keys/`.
   Seed the real invites with `bunx convex run --prod seed:run "…"` (as in step 4 above) and send
   each person their code. Never set `CADENCE_DEMO` there. The production URL is on the Convex
   dashboard; keep it out of the repo.
   For emails, set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` there too.
2. **EAS project:** done (29 Dec 2026): `@xolace-inc-org/cadence`, its id in `app.json` (`owner`,
   `extra.eas.projectId`; not a secret) and the build profiles in `eas.json`: `preview` (an Android
   file to install directly), `production` (for the stores) and `production-apk` (production's server, as an Android
   file to install directly). You need `bunx eas-cli login` with an account in that
   organisation. Each environment has its Convex URL as an EAS variable (`production`: production's; `preview` and
   `development`: dev's), not in
   `eas.json` (the repo is public). To change one:
   `bunx eas-cli env:set --environment production --name EXPO_PUBLIC_CONVEX_URL --value <production URL> --visibility sensitive`
   (`EXPO_PUBLIC_` values end up in the app, so not `secret`), and the same for `preview` with the
   dev deployment's.
   **Android pushes** go through Firebase (project linked 29 Dec 2026). Its private key is on Expo (project
   → Credentials → Android → FCM V1), and `google-services.json` reaches each build as the EAS file
   variable `GOOGLE_SERVICES_JSON`, which `app.config.ts` adds to `app.json`. Git ignores both files:
   never commit them. The keystore is on Expo too: never make a second one, or updates won't install.
3. **iPhone:** `bunx eas-cli build --platform ios --profile production` (run it in a terminal you
   can answer: it sets up the certificates and the push key with the team's Apple Developer
   account), then the Apple account's owner submits it to
   TestFlight, to the team's own testers. From the command line that is
   `bunx eas-cli submit --platform ios --no-auto-testflight-setup`: always with that option, or Expo makes a
   tester group of its own ("Team (Expo)"). The App Store
   Connect record needs a name no other app uses; if "Cadence" is taken, use another there (the
   name on the phone stays Cadence).

**Version numbers** (the team's call, 31 Dec 2026), `version` in `app.json`: `big.feature.small`. Before a build or
an update goes out, move it with `bun run next-version big | feature | small` (2.0.0: Cadence changed completely;
1.1.0: something new; 1.1.1: a fix or small change), then commit. The build number is separate: EAS counts it.

- `runtimeVersion` says which builds an update fits, and is set by hand, apart from `version`. Add `--build` to
  `next-version` for anything native (a package with native code, an Expo SDK upgrade, icons, permissions, `app.json`
  settings): it moves too, so a later update can't reach an older build and crash it. Otherwise leave it alone.

**Over-the-air updates** (`expo-updates`; the team's call, 29 Dec 2026): only when the team asks for one, for
the changes they name; never as part of a commit or a merge.

- `bun run send-update "What's new"` (`scripts/send-update.mjs`) sends the app's code and pictures to the
  `production` channel, then announces the version (`releases:announce`, production). `--try` only says what it
  would do. It refuses while anything isn't committed, as it sends the whole folder.
- A new build: once it's on TestFlight or can be downloaded, `--build --ios <link> --android <link>` announces it.
- Server changes go out with `convex deploy`, before the update that needs them.
- To preview builds: `bunx eas-cli update --channel preview --environment preview --message "…"` (nothing is announced).
- **The card** (`components/update-gate.tsx`): an older app asks `releases.newerThan` when it opens or comes back, and
  offers the newest. "Later" lasts until the app is next opened. When everyone must have it (`isRequired`, on any version they
  missed), it can't be closed. It shows only when this phone can really get it. Never while a form has changes.
- Whether everyone must have it: `--must` as it's sent, or Settings → App versions (super admin; `releases.setRequired`),
  only when the project lead says so. `newerThan` is public with no caller to check, on purpose.

## Phases

- [x] **Phase 1 — Foundation:** Expo (iOS + web) + Convex, schema for all tables, Convex Auth
      (email + password, invite-only), admin/member roles, permission helpers, settings, seed,
      app shell with tabs, offline banner, welcome screen (dots spell "cadence"). Real invites
      seeded on dev; real sign-up done; runs on iPhone via Expo Go. Branch `cadence-phase-1`.
- [x] **Phase 2 — Features & tasks:** create/edit features and tasks with acceptance criteria
      (admin, web + phone), proposals + approval, owner/peer reviewer/deadline, shared board with
      filters, task detail. Branch `cadence-phase-2`; the bento Board + demo data on
      `cadence-phase-2-boardscreen`; the black task page on `cadence-phase-2-taskscreen`; the
      black feature + person pages and the feature "next up" on `cadence-phase-2-featurescreen`.
      _Audit fixes: batches 1–3 on `cadence-phase-2-hardening`, `-themes`, `-fixes`._
      _Ticked 11 Nov: walked through by an admin (a demo admin account) and a member on iPhone
      and web, every check passed (walkthrough fixes on `cadence-phase-2-4-walkthrough`)._
- [x] **Phase 3 — Settings:** the Settings tab built from Native Cook's "Clay Relight Settings"
      block (`src/components/settings/`): the Dark mode switch is the app theme (overrides the
      phone, remembered per device); five rows (Notifications, Daily log reminder, People, Team
      rules, Account & security) with clay icons; Account page (profile, sign out). Branch
      `cadence-phase-3-settings-screen`. People page (team grid, editorial person cards, invites
      with codes to share, roles, deactivate) and every overlay as a swipe-to-close Sheet over a
      blurred page: `cadence-phase-3-peoplescreen`. Team rules page (admin task reviewer,
      digest/reminder times (a time wheel then; whole hours since Phase 7), read-only time zone, late window) and the
      Notifications / Daily log reminder time sheets: `cadence-phase-3-teamrulesscreen`.
      End-of-phase audit done 10 Nov (System audit doc, "Phase 3 audit" tab); fixes on
      `cadence-phase-3-audit`, also brought into `cadence-phase-4`. _Ticked 13 Nov: iPhone
      checks 10 Nov, member walkthrough 11 Nov, re-check 13 Nov passed except the page blur
      behind a card on iPhone (it dims but stays sharp), parked by the project lead (see Open
      decisions)._
- [x] **Phase 4 — Progress & extensions:** owners' updates (status, a drag bar for progress, a
      note; blocked needs one), comments and each task's history, the hourly overdue flag,
      requests for more time (admins decide; the admin task reviewer for an admin's own task, or
      the other admins when the reviewer can't; withdraw) with the late rule, direct deadline
      moves judged by the same rule, the Activity page (from the Board's red tile), and requests
      on the Admin tab, My Tasks and the waiting tile. Branch `cadence-phase-4` (includes Phase
      3's audit fixes); end-of-phase audit in the System audit doc's "Phase 4 audit" tab.
      _Ticked 11 Nov: walked through by an admin and a member on iPhone and web, every check
      passed; the team's notes (confirmations after saves, the "Ask for more time" button and
      calendar, the red tile now "team activity") fixed on `cadence-phase-2-4-walkthrough`._
- [x] **Phase 5 — Daily logs:** weekday log form, weekend one-liner, history, missed weekdays;
      the Logs tab with its website design too. Branch `cadence-phase-5` (from `main`, 13 Nov).
      _Server rules, `missedDays` and the nightly job; the Logs tab (phone) and page (website),
      a person's logs, the log form, "Daily logs" on People cards. End-of-phase audit done 14 Nov
      (System audit doc, "Phase 5 audit" tab); fixes on `cadence-web-sidebar` (which also holds
      the hover sidebar). Ticked 14 Nov: the project lead checked the Logs screens and the phone's save
      button on iPhone, and they passed._
- [x] **Phase 6 — Peer review & verification:** peer review for code tasks, submit with proof,
      verification queue (admin task reviewer for admin-owned tasks), feature status rollup.
      Branch `cadence-phase-6` (from `cadence-web-sidebar`, 14 Nov). _Server rules
      (`convex/reviews.ts`, `lib/reviews.ts`, `features.markShipped`); the review card and the
      owner's ask/submit sheet on the task page (phone and website panel), Reviews waiting on
      you (My Tasks), To verify and Ready to go live (Admin), In review on the waiting page, Mark
      as live on the feature page. Links only as proof for now (the project lead's call). Ticked 14 Nov:
      the project lead checked the review screens on iPhone and the owner's side on the website; the
      end-of-phase audit is in the System audit doc's "Phase 6 audit" tab, its fixes on this
      branch._
- [ ] **Phase 7 — Notifications & release:** push tokens, immediate pushes, digest + reminder
      crons, empty/loading/error states, EAS build to TestFlight, web deploy. Branch
      `cadence-phase-7` (from `main`, 14 Nov). _The project lead's decisions (14 Nov) are below
      under "Phase 7 decisions". Built 14 Nov: the app's identity, admin-issued reset codes,
      whole-hour team times, the pushes, the digest and reminder, the empty/loading/error/offline
      pass. Built 1–3 Dec: website designs for the remaining screens, a new design for Logs,
      and Enter on every link in the website layout.
      Reduce Motion back on for the website and packages updated 28 Dec
      (`cadence-phase-7-release-prep`).
      **Still to do** (docs/HANDOVER.md has the order): the EAS project, a fresh
      production deployment, the TestFlight build (and checking the pushes, digest and reminder on it), the website on EAS Hosting, the end-of-phase audit and
      a walkthrough; then tick it and merge into `main`._

## Open decisions (carry forward)

- **The page blur behind a card doesn't show on iPhone** (parked by the project lead, 13 Nov): cards
  open, dim the page and close as they should; the page just stays sharp. Three tries on
  `cadence-phase-2-4-walkthrough` didn't fix it (blur strength as React state, the blur created on
  the Modal's `onShow`, a tiny intensity nudge once the card settles). Likely cause: expo-blur's
  iOS view applies its blur in `draw(_:)`, which UIKit skips while the view is 0×0 and doesn't
  repeat once it's sized; expo/expo PR #52291 (merged 26 Oct) moves it to `layoutSubviews`, but
  it isn't in expo-blur 58.0.7, the version the app uses. Revisit when an
  expo-blur release has it; a TestFlight build on 58.0.7 will most likely look the same. Web is
  fine.
- **Proof is links only** (the project lead's call, 14 Nov): no screenshot or file upload yet, though
  REQUIREMENTS.md still lists them. `verifications.proofStorageId` is kept, unused, for when
  uploads come.
- **Phase 7 decisions** (the project lead's answers, 14 Nov, from the loose-ends review):
  - _App identity:_ "Cadence" on the phone, bundle ID `com.xolace.cadence`, scheme `cadence`
    (set in `app.json`).
  - _Production:_ a **fresh** Convex production deployment with real invites; the team signs up
    again there. Dev stays the playground (demo data and all); never `CADENCE_DEMO` on prod. The
    steps: How to run → Production.
  - _Digest and reminder times:_ **whole hours only** (the Team rules picker offers hours; one
    hourly cron checks whose hour it is; no "sent" table).
  - _Pushes:_ the spec's list (assigned; review or verification requested; verified or changes
    requested; extension or proposal decided) **plus** being named a task's peer reviewer, "your
    code was approved", a request for more time (to whoever decides it) and a new proposal (to
    admins). Silent: a request taken back, or closed by Cadence.
  - _8am digest:_ "waiting on you" counts everything (reviews and verifications, requests for
    more time you decide, proposals for admins); Monday checks Friday's log; the overdue list
    is tasks still in the owner's hands (not in review or submitted).
  - _Setup:_ `expo-notifications` and `expo-device` approved (`bunx expo install`); an EAS
    project; the website on **EAS Hosting** (`eas deploy`).
    `users.pushToken` holds one device per person, cleared on sign-out and deactivation.
  - _Website layouts:_ the remaining screens got website designs in Phase 7, each from
    references the project lead picked, then a clickable mockup they approved (the Board, the
    feature and task pages, the sidebar and the first Logs page had theirs earlier). My Tasks (`daba36c`): the Filko, VOXIE and
    calendar.me pins. Admin (`c95f391`): PulseTrack, Crextio and Salesforce. Activity
    (`e63a1c8`): Tasktally and Activity Log, plus "new since you last looked" (the sidebar
    count), an "N new" pill, About me and last active (asked for after the mockup). The Board
    lists, waiting page included (`729f702`): the Board's own Learnify pin. The Settings group
    (Settings, People, Team rules, Account; `6116f4a`): the phone's own Clay Relight and People
    designs. The task panel's cards (notices, more time, the review, the history; `c6d9316`):
    Task Management and GetDone. A person's work on a feature (`fd1f648`): Crextio, Polysure and
    AIZCRM, plus what the mockup added (last active, the next-deadline ring, the deadlines
    timeline, their week of logs). The signed-out pages (`0d6959e`): the "Stated" login clip,
    kept as minimal as it is (a first mockup on a Smoove poster was turned down). Not found
    (`8308a01`): a "404 in space" picture, the 404 drawn in the wordmark's dots. The Logs page
    and each person's logs (`8749ac1`, `d3e4b31`): the Tasktally pin (a feed of the week, the
    team column, your log at the head); a first redesign of only the person's page was reverted
    except for its search, filter and side card. Enter on every website link: `08c8d44`.
    Each screen was built on its own branch, stacked, and `cadence-phase-7` was fast-forwarded
    to hold them all (1 Dec, then 4 Dec at `08c8d44`). The last six screen branches
    (`cadence-phase-7-taskcardsscreen` to `-logsscreen`) are still on the old repo and hold nothing
    `cadence-phase-7` doesn't, so they can be deleted.
  - _Password reset:_ an **admin-issued one-time reset code**: an admin taps Reset password on
    a person's People card and gets a code to hand over, like invite codes. No email (Resend
    stays postponed).
- **Phase numbers:** REQUIREMENTS.md numbers the build phases differently: Settings became a
  phase of its own (3 here), so its 3 to 6 are this file's 4 to 7, and its "v1 launches after
  phase 6" means Phase 7 here. This file's numbering is the one in use.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
