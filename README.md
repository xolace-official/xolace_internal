# Cadence

Internal task and accountability app for the Xolace founding team: features, tasks, owners,
deadlines, talks, daily logs and checking that work is really done. A phone app for iPhone and Android.

**Status (31 Dec 2026):** `main` has Phases 1 to 6, Phase 7 (notifications and release, built but not
released yet), the phone-only redesign and teams. Chats, feedback, several accounts and app versions are on
`cadence-phase-7-chats-and-versions`, not merged yet.

- **Picking the project up? Start here:** [docs/HANDOVER.md](docs/HANDOVER.md)
- **Working on the code (setup, conventions, phases):** [CLAUDE.md](CLAUDE.md)
- **What's built, in plain language:** [docs/FEATURES.md](docs/FEATURES.md)
- **The original spec:** [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

## Quick start

```bash
bun install
bun run convex   # first run: log in to Convex and pick the project; writes .env.local
bun start        # Expo dev server; scan the code with Expo Go on your phone
```

On an existing project, your first `bun run convex` makes your own dev deployment, empty. Setting
it up (auth signing keys, seeding invites) and production are in
[CLAUDE.md → How to run](CLAUDE.md#how-to-run); where the team's data lives is in
[docs/HANDOVER.md → Convex deployments](docs/HANDOVER.md#convex-deployments).

## Stack

- [Expo](https://docs.expo.dev/) SDK 58 + [Expo Router](https://docs.expo.dev/router/introduction)
  (routes in `src/app`), TypeScript strict, React Compiler
- Its own UI kit (`src/components/ui/`), with [Uniwind](https://docs.uniwind.dev) (Tailwind CSS for
  React Native) and [HeroUI Native](https://heroui.com/docs/native)'s theme
- [Convex](https://docs.convex.dev/) backend with [Convex Auth](https://labs.convex.dev/auth)
  (email + password, invite-only)
- Reanimated and Skia for motion; it all runs in Expo Go
- bun, ESLint + Prettier, Vitest + convex-test
