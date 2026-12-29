import { ACCESS_LEVELS, reaches, type Access, type AccessArea } from "@convex/lib/access";

/** Each part of what someone can do, and what each of its levels means. */
export const ACCESS_WORDS: {
  [A in AccessArea]: { title: string; levels: Record<Access[A], { label: string; about: string }> };
} = {
  work: {
    title: "Tasks and features",
    levels: {
      see: { label: "Can see", about: "Suggests ideas, and updates their own tasks" },
      do: { label: "Can see and do", about: "Also makes tasks and features, and answers ideas" },
      edit: {
        label: "Can see, do and edit",
        about: "Also changes tasks and due dates, and marks features live",
      },
    },
  },
  people: {
    title: "People",
    levels: {
      see: { label: "Can see", about: "Who's on the team" },
      invite: { label: "Can see and invite", about: "Also brings new people in" },
      manage: {
        label: "Can see, invite and manage",
        about: "Also changes what others can do, and switches accounts off",
      },
    },
  },
  logs: {
    title: "Everyone's logs",
    levels: {
      none: { label: "Can't see", about: "Only their own" },
      see: { label: "Can see", about: "What everyone wrote each day" },
    },
  },
  checks: {
    title: "Finished work",
    levels: {
      see: { label: "Can see", about: "What's waiting to be checked" },
      check: { label: "Can check it", about: "Also says it's done, or asks for changes" },
      time: {
        label: "Can check it and give more time",
        about: "Also answers requests for more time",
      },
    },
  },
  rules: {
    title: "Team rules",
    levels: {
      see: { label: "Can see", about: "How the team works" },
      edit: { label: "Can see and change", about: "Also changes the rules for everyone" },
    },
  },
};

export const levelLabel = <A extends AccessArea>(area: A, level: Access[A]): string =>
  ACCESS_WORDS[area].levels[level].label;

/** The levels of one part that someone with `mine` can give, lowest first: none above their own. */
export function levelsToGive<A extends AccessArea>(area: A, mine: Access): Access[A][] {
  return (ACCESS_LEVELS[area] as readonly Access[A][]).filter((level) =>
    reaches(mine, area, level)
  );
}
