# Cadence — Handover

Start here if you're picking Cadence up. This page says where the project stands, what's left
to finish version 1, what you need from the project lead, and how the work has been done so far.
It was written on **12 Dec 2026**, when the project changed hands, and last brought up to date on
**31 Dec 2026**. Keep it in step until version
1 is out (CLAUDE.md → Definition of done, step 6); after that it has done its job.

"The project lead" in these docs means whoever led Cadence's first build (Oct–Dec 2026). Their
decisions are recorded where they apply (CLAUDE.md → Open decisions and Phase 7 decisions) and
stand until the team changes them.

## Where things stand

- **Cadence is a phone app, for iPhone and Android.** The website was dropped and its code removed in
  Dec 2026. Older notes (REQUIREMENTS.md, the phase history in CLAUDE.md) still mention it.
- **Phases 1 to 6 are done and ticked:** sign-in and roles; features, tasks, ideas and the Board;
  Settings, People and Team rules; progress, comments, requests for more time and Activity; daily
  logs; code review, checking and feature stages.
- **Phase 7 (notifications and release) is built but not released:** the app's name and ID (Cadence,
  `com.xolace.cadence`), emails (invite, confirm, reset, password changed), password reset codes, the pushes, the morning summary and the
  weekday log reminder. No phone can get a push until there's a real build installed; Expo Go
  can't.
- **The redesign (Dec 2026)** is on `main`: every screen made simpler, five tabs (Board,
  Tasks, Talks, Logs, Profile), the new Talks tab, and an account people can edit. FEATURES.md
  describes it. The main flows were tested in a browser preview on 29 Dec; **the finished redesign
  still needs a walkthrough on real phones.**
- **Chats, groups, feedback, several accounts, deleting your account and app versions** (31 Dec) are on `main`,
  with an audit of the whole project and its fixes. The production server doesn't have them yet: run `bunx convex deploy` before any build or update made from it. Calls
  aren't built (the buttons say coming soon).
- **Chats on Stream** (31 Dec, branch `cadence-phase-7-stream-chat`): rebuilt after WhatsApp, with voice notes, files, threads, polls,
  ticks and search. Tested in a browser between two people on the dev Stream app; **not on a real phone yet.** It adds `expo-audio` (with `expo-asset`),
  `expo-document-picker`, `expo-screen-capture` and `react-native-webview`, so installed apps need a new build (`next-version … --build`), after the server.
  Messages written before it don't show any more.
- **Teams (built, 29 Dec):** many teams can use Cadence, each seeing only its own work. Everything belongs to a team, and `teams:moveIn` puts an existing deployment into its
  first one, and `teams:inviteSuperAdmin` says who runs Cadence (CLAUDE.md → How to run, step 7); Teams,
  where they're created, paused and closed; the steps a head follows to set up; and a level for each
  part of what each person can do. Still to do: a walkthrough on real phones.
- **Not started:** the release itself (the TestFlight build; the production Convex deployment is ready)
  and Phase 7's end-of-phase audit. The checklist is below.

## The docs

| File                                                                         | What it's for                                                                                                                    |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [README.md](../README.md)                                                    | Quick start, and a one-line status                                                                                               |
| [CLAUDE.md](../CLAUDE.md)                                                    | The developer's guide: stack, folders, conventions, how to run, the phases, open decisions. Claude Code reads it on its own, too |
| [docs/FEATURES.md](FEATURES.md)                                              | Everything that's built, screen by screen, in plain language. Update it whenever a feature or screen changes                     |
| [docs/REQUIREMENTS.md](REQUIREMENTS.md)                                      | The original spec (22 Oct 2026), kept as written. Where the app differs, CLAUDE.md and FEATURES.md describe what's built         |
| [convex/\_generated/ai/guidelines.md](../convex/_generated/ai/guidelines.md) | Convex's own rules for writing backend code; read it before changing `convex/`                                                   |

Much of Cadence was built with Claude Code, which is why the main guide is called CLAUDE.md. It
reads the same for a person.

## Repos and branches

- **The team's repo is `github.com/xolace-official/xolace_internal`.** Work and push here (the
  team's call, 29 Dec 2026). Clone it fresh and it is your `origin`.
- **The old repo** is under the project lead's own GitHub account and keeps the earlier phase
  branches as history. Don't push to it. If your clone came from it, `origin` still means the old
  repo: add the team's with `git remote add xolace https://github.com/xolace-official/xolace_internal.git`
  and push there. `git remote -v` shows which is which.
- **The repos are public.** Never commit secrets, real email addresses, or Convex deployment
  names and URLs. `.env.local` (git-ignored) holds your own.

| Branch                                     | Where        | What's on it                                                                                   |
| ------------------------------------------ | ------------ | ---------------------------------------------------------------------------------------------- |
| `main`                                     | Team's repo  | All of Cadence so far: every phase, then the phone-only redesign. **Start new branches here.** |
| `main`, `cadence-phase-*`, `cadence-web-*` | The old repo | History. The team's `main` already contains Phases 1 to 7                                      |

## Convex deployments

- **Each person on the Convex team gets their own dev deployment.** Your first `bunx convex dev`
  makes yours (pick a cloud one: a phone can't reach a local one). It starts empty, so run
  CLAUDE.md → How to run → First-time setup, steps 3 to 5, on it: signing keys, an invite for
  yourself as an admin, and demo data if you want it.
- **The team's accounts and data so far live on the project lead's dev deployment**: everyone
  signed up there, and it has demo data (`demo:seed`) on it. It stays the shared playground
  until production exists. To work against it rather than your own, ask the project lead for its
  name and point your `.env.local` at it (check the Convex docs on team members' dev
  deployments). On it, the project lead's own account was made an admin with `demo:setRole` for
  testing (1 Dec); switch it back to member if it shouldn't stay one.
- **Before the project lead leaves the Convex team,** check with Convex what happens to their dev
  deployment, or wait until production is live: the team's data so far is on it.
- **Production is live, with its own accounts** (TestFlight builds use it). It is a fresh deployment the team signs up to again
  (Finishing Phase 7, step 5).

## Access to hand over

The new owner needs these from the project lead (none of it belongs in the repo):

- [ ] Write access to the team's GitHub repo (see above).
- [ ] A seat on the Convex team that owns the Cadence project.
- [ ] A seat in the Expo organisation that owns the EAS project, `xolace-inc-org` (builds, pushes).
- [ ] The team's Apple Developer account, for TestFlight.
- [ ] For Android: a Google Play Console account to share the app. (The Firebase project that carries
      its notifications is set up: CLAUDE.md → Production, step 2.)
- [ ] The "System audit" doc, where the end-of-phase audits for Phases 3 to 6 are written up.

## Finishing Phase 7

In this order. The commands are in CLAUDE.md → How to run → Production.

1. **Get running** (CLAUDE.md → How to run, and Convex deployments above).
2. **Try the redesign on phones** in Expo Go, an iPhone and an Android, as an admin and as a member.
   Look at what a preview can't show: pull to refresh, swiping cards closed, the keyboard, haptics.
3. **The app icon** is done (29 Dec): the closing ring, on blue. Expo Go shows its own icon, so check it on
   the first real build: iPhone light, dark and tinted, Android, the loading screen, a notification.
4. **The EAS project** exists (29 Dec): `@xolace-inc-org/cadence`, linked in `app.json`, with the build
   profiles in `eas.json`. Its Convex URLs are set too. An Android build failed in Dec; `eas.json` now gives Gradle
   fewer workers and more memory, the likely cause, but **no Android build has run since to prove it.**
5. **A fresh production Convex deployment** is live (29 Dec; the project lead's call: the team signs up again
   there with new invites; dev stays the playground). Never switch demo data on there.
6. **The app on phones:** iPhone through TestFlight, and an Android build (CLAUDE.md has the iPhone
   commands; the Android ones still have to be worked out). Both use the production Convex URL.
   Then check what Expo Go couldn't, with at least two people signed in on phones (nobody gets a
   push about what they did themselves):
   - each push (FEATURES.md → Behind the scenes lists them), and that tapping one opens the right
     page;
   - the morning summary and the reminder: set their hours in Team rules to the coming hour. The summary
     only goes to someone with something due, overdue or waiting on them, and the reminder never
     on the day a person joined, so try them a day after signing up, with some work planned.
7. **The end-of-phase audit:** CLAUDE.md → Definition of done, plus a full pass over the backend,
   the app, navigation and UX, and security. Write it up like the earlier phases'.
8. **Walk through it** with the team, on iPhone and Android. Then tick Phase 7 in CLAUDE.md, and
   update FEATURES.md ("Coming next"), the README's status line and this page.

## Known gaps and parked items

All in CLAUDE.md → Open decisions, with the detail:

- The page behind a card doesn't blur on iPhone (it dims); parked until an expo-blur release has
  the fix, so expect the same on the TestFlight build.
- To check on phones after the audit: the keyboard over cards and reply boxes on Android, sending an iPhone photo in a
  chat, and the update card while a form is open. For the new chats: voice notes, opening files, swiping to reply, and that a
  screenshot and a screen recording are refused.
- The photo and camera permission words changed in `app.json`: they need a new build, not an update.
- `@react-native-community/datetimepicker` isn't used any more; remove it with the next change to native packages.
- Proof of work is links only; no screenshots or files yet (the project lead's call).

**Package health** (checked 29 Dec 2026): `bun audit` reports 46 advisories, 2 critical and 15 high, all
in packages other packages bring in. Both critical ones are in development tools (cross-spawn, vite),
not in the app itself. `expo-doctor` finds `@expo/log-box` installed twice: reinstall the packages from
scratch before the first build. Convex Auth 0.0.101 fixes three critical advisories, so **redeploy
`convex/` to every deployment in use**. New advisories keep being published, so check again before
release. Package changes need the team's agreement first.

## How the work has been done

The detail is in CLAUDE.md → Workflow and Definition of done. In short:

- **One branch per phase** (`cadence-phase-N`, from `main`); a screen or a batch of fixes on its
  own branch on top, folded back in when done. A ticked phase goes into `main`.
- **A full audit before every commit:** typecheck, lint, Prettier, tests, `expo-doctor`, both
  production exports (iOS and Android), `bun audit`, a secrets scan, and a clean merge with `main`.
- **Expo Go first:** no package with native code that Expo Go doesn't already have.
- **bun**, with `bunx expo install` for Expo and React Native packages. No new package without
  the team agreeing to it.
- **Push to the team's repo only**, never force. Claude Code was told to push only when asked.
- **Ask, don't guess:** anything that changes what people see or how the rules work goes to the
  team first.
- **New screens** start as a few clickable options the team picks from, then get built from the shared kit
  (`src/components/ui/`).
- **Demo data and role switching are for dev only**; the commands refuse to run without
  `CADENCE_DEMO=on`, which production must never have.
- **The docs are kept in step** with every change: FEATURES.md, CLAUDE.md, and this page and the
  README's status line while Phase 7 is open.
