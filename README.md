# Cadence

Internal task and accountability app for the Xolace founding team: features, tasks, owners,
deadlines, daily logs and verification, on iOS and web.

**Status (12 Dec 2026):** Phases 1 to 6 are done and on `main`. Phase 7 (notifications and
release) is built on `cadence-phase-7` but not released yet.

- **Picking the project up? Start here:** [docs/HANDOVER.md](docs/HANDOVER.md)
- **Working on the code (setup, conventions, phases):** [CLAUDE.md](CLAUDE.md)
- **What's built, in plain language:** [docs/FEATURES.md](docs/FEATURES.md)
- **The original spec:** [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)

## Quick start

```bash
bun install
bun run convex   # first run: log in to Convex and pick the project; writes .env.local
bun start        # Expo dev server; press w for web
```

On an existing project, your first `bun run convex` makes your own dev deployment, empty. Setting
it up (auth signing keys, seeding invites) and production are in
[CLAUDE.md → How to run](CLAUDE.md#how-to-run); where the team's data lives is in
[docs/HANDOVER.md → Convex deployments](docs/HANDOVER.md#convex-deployments).

## Stack

- [Expo](https://docs.expo.dev/) SDK 58 + [Expo Router](https://docs.expo.dev/router/introduction)
  (routes in `src/app`), TypeScript strict, React Compiler
- [HeroUI Native](https://heroui.com/docs/native) components with
  [Uniwind](https://docs.uniwind.dev) (Tailwind CSS for React Native)
- [Convex](https://docs.convex.dev/) backend with [Convex Auth](https://labs.convex.dev/auth)
  (email + password, invite-only)
- [GSAP](https://gsap.com/) for the website's motion; Skia and Reanimated on iPhone
- bun, ESLint + Prettier, Vitest + convex-test
