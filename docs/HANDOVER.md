# Cadence — Handover

Start here if you're picking Cadence up. This page says where the project stands, what's left
to finish version 1, what you need from the project lead, and how the work has been done so far.
It was written on **12 Dec 2026**, when the project changed hands. Keep it in step until version
1 is out (CLAUDE.md → Definition of done, step 6); after that it has done its job.

"The project lead" in these docs means whoever led Cadence's first build (Oct–Dec 2026). Their
decisions are recorded where they apply (CLAUDE.md → Open decisions and Phase 7 decisions) and
stand until the team changes them.

## Where things stand

- **Phases 1 to 6 are done and ticked**, and they're on `main`: sign-in and roles; features,
  tasks, proposals and the Board; Settings, People and Team rules; progress, comments, requests
  for more time and Activity; daily logs; peer review, verification and feature stages. Phases 2
  to 4 were walked through by an admin and a member on iPhone and the web; the project lead
  checked 5 and 6 (CLAUDE.md → Phases has the detail).
- **Phase 7 (notifications and release) is built but not released.** On `cadence-phase-7`:
  - the app's name and bundle ID (Cadence, `com.xolace.cadence`), admin-issued password reset
    codes, whole-hour team times;
  - the immediate pushes, the morning digest and the weekday log reminder (in the code; no phone
    can get them until the EAS project exists and its id is in `app.json`, so the team first gets
    them with the TestFlight build);
  - the empty, loading, error and offline states;
  - website designs for the remaining screens and a new design for Logs (1–3 Dec), each from
    references the project lead chose (the Board, the feature and task pages and the sidebar had
    theirs earlier);
  - every link in the website layout opens on Enter.
- **Not started:** the release itself (EAS project, TestFlight, a production Convex deployment,
  the website online), and Phase 7's end-of-phase audit. The checklist is below.
- **28 Dec 2026**, on `cadence-phase-7-release-prep`: Reduce Motion is back on for the website,
  and Convex Auth, Convex and the Expo packages are updated (Package health, below).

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

- **`origin`** is the GitHub repo that holds all of Cadence: `main`, every phase branch and
  everything since. Work here. It sits under the project lead's own GitHub account, so **decide
  where it should live before they step away**: transfer it to the team's GitHub organisation,
  or move Cadence into `upstream`.
- **`upstream`** is the Technical team's repo. It holds only the starter template; none of
  Cadence's work has gone there. Don't push to it unless the team decides to move Cadence there.
- **The repos are public.** Never commit secrets, real email addresses, or Convex deployment
  names and URLs. `.env.local` (git-ignored) holds your own.

| Branch                                                                                                | What's on it                                                                                                                   |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `main`                                                                                                | Phases 1 to 6 (`c0209e9`)                                                                                                      |
| `cadence-phase-7`                                                                                     | Phase 7 so far, on top of `main`. **Continue here.**                                                                           |
| `cadence-phase-7-taskcardsscreen` … `cadence-phase-7-logsscreen` (6)                                  | The last website screens, one branch each. All of it is already in `cadence-phase-7`, so they can be deleted                   |
| Older branches (`cadence-phase-1` to `-6`, `cadence-web-*`, `cadence-phase-2-*`, `cadence-phase-3-*`) | History. All of it is in `main` (`cadence-phase-3-audit` was brought in as a copy, `60cfa7e`, so git doesn't see it as merged) |

## Convex deployments

- **Each person on the Convex team gets their own dev deployment.** Your first `bunx convex dev`
  makes yours (pick a cloud one: the iPhone can't reach a local one). It starts empty, so run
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
- **Production doesn't exist yet.** It will be a fresh deployment the team signs up to again
  (Finishing Phase 7, step 4).

## Access to hand over

The new owner needs these from the project lead (none of it belongs in the repo):

- [ ] Write access to the `origin` GitHub repo (or the repo moved, see above).
- [ ] A seat on the Convex team that owns the Cadence project.
- [ ] The Expo account or organisation that will own the EAS project (builds, pushes, hosting).
- [ ] The team's Apple Developer account, for TestFlight.
- [ ] The "System audit" doc, where the end-of-phase audits for Phases 3 to 6 are written up.
- [ ] If they're wanted for future screens: the approved website mockups and the references
      (Pinterest pins, clips) they were built from. They aren't in the repo.

## Finishing Phase 7

In this order. The commands are in CLAUDE.md → How to run → Production.

1. **Get running** (CLAUDE.md → How to run, and Convex deployments above).
2. **Reduce Motion on the website.** Switched back on (28 Dec). Still to check: the signed-in
   website with the computer's Reduce Motion setting on; things should appear in place without
   moving.
3. **The EAS project**, under the team's Expo organisation (`--account`), and its `eas.json`.
   This writes the project id into `app.json` (`extra.eas.projectId`), which the phone needs
   before it can register for pushes. The id isn't a secret; commit it.
4. **A fresh production Convex deployment** (the project lead's call: the team signs up again
   there with new invites; dev stays the playground). Never switch demo data on there.
5. **The iPhone app on TestFlight**, built with the production Convex URL (Production, step 2),
   submitted and installed. Then check what Expo Go couldn't, with at least two people signed in
   on iPhones (nobody gets a push about what they did themselves):
   - each push (FEATURES.md → Behind the scenes lists them), and that tapping one opens the right
     page;
   - the digest and the reminder: set their hours in Team rules to the coming hour. The digest
     only goes to someone with something due, overdue or waiting on them, and the reminder never
     on the day a person joined, so try them a day after signing up, with some work planned.
6. **The website online** with EAS Hosting, built with the production Convex URL. Check signing
   in, refreshing on a deep link (`/tasks/<id>`), and an address that doesn't exist.
7. **The end-of-phase audit:** CLAUDE.md → Definition of done, plus a full pass over the backend,
   the app, navigation and UX, and security. Write it up like the earlier phases'.
8. **Walk through it** with the team on iPhone and web. Then tick Phase 7 in CLAUDE.md, and
   update FEATURES.md (its status line and "Coming next"), the README's status line and this page.
9. **Merge `cadence-phase-7` into `main`** (a pull request on `origin`), and delete the stacked
   screen branches.

## Known gaps and parked items

All in CLAUDE.md → Open decisions, with the detail:

- The page behind a card doesn't blur on iPhone (it dims); parked until an expo-blur release has
  the fix, so expect the same on the TestFlight build. Fine on the web.
- Proof of work is links only; no screenshots or files yet (the project lead's call).
- On the web, HeroUI's buttons flash black when pressed (a HeroUI limitation).
- Links in the phone layout (also shown in a browser window narrower than 1,000 px) don't open on
  Enter yet; the website layout's do.
- On the web, screen readers never hear an `accessibilityHint` (React Native Web drops it), in the
  website's own screens and in shared parts the website shows too.

**Package health** (checked 28 Dec 2026): Convex Auth went from 0.0.96 to 0.0.101, which fixes three
critical advisories; **redeploy `convex/` to every deployment in use to get the fix there**.
Convex went to 1.52.0, and the Expo packages to the versions SDK 58 expects. `bun audit` still
reports 42 advisories, 2 critical and 14 high, all in packages other packages bring in: both
critical ones are in lint and test tooling (cross-spawn, vite). New advisories keep being
published, so check again before release. Package changes need the team's agreement first.

## How the work has been done

The detail is in CLAUDE.md → Workflow and Definition of done. In short:

- **One branch per phase** (`cadence-phase-N`, from `main`); a screen or a batch of fixes on its
  own branch on top, folded back in when done. A ticked phase goes into `main`.
- **A full audit before every commit:** typecheck, lint, Prettier, tests, `expo-doctor`, both
  production exports (iOS and web), `bun audit`, a secrets scan, and a clean merge with `main`.
- **bun**, with `bunx expo install` for Expo and React Native packages. No new package without
  the team agreeing to it.
- **Push to `origin` only**, never force. Claude Code was told to push only when asked.
- **Ask, don't guess:** anything that changes what people see or how the rules work goes to the
  team first.
- **Website screens** were designed from references (Pinterest pins, clips) the project lead
  picked, turned into a clickable mockup, approved, then built. Website motion uses GSAP, only in
  `*.web.ts(x)` files, so it never reaches the iPhone app.
- **Demo data and role switching are for dev only**; the commands refuse to run without
  `CADENCE_DEMO=on`, which production must never have.
- **The docs are kept in step** with every change: FEATURES.md, CLAUDE.md, and this page and the
  README's status line while Phase 7 is open.
