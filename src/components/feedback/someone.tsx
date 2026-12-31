import type { FunctionReturnType } from "convex/server";
import type { JSX } from "react";

import type { api } from "@convex/_generated/api";

import { firstName } from "@/components/board/task-lines";
import { Avatar } from "@/components/people/avatar";
import { symbols } from "@/components/ui/sym";

export type FeedbackItem = FunctionReturnType<typeof api.feedback.list>["page"][number];
export type Someone = FeedbackItem["from"];

/** "You", a name, or "Cadence" for whoever runs it. */
export const nameOf = ({ isYou, person }: Someone): string =>
  isYou ? "You" : (person?.name ?? "Cadence");

/** The same inside a sentence, first name only: "you", "Ama", "Cadence". */
export const shortNameOf = ({ isYou, person }: Someone): string =>
  isYou ? "you" : person === null ? "Cadence" : firstName(person.name);

/** Several, inside a sentence: "Ama", "Ama and Kofi", "you, Ama and Kofi". */
export function listNames(names: readonly string[]): string {
  return names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Who it's for, short enough for one line: "Ama Mensah", "Ama and Kofi", "Ama, Kofi and 2 others". */
export function shortListOf(people: readonly Someone[]): string {
  if (people.length === 1) return nameOf(people[0]);
  const names = people.map(shortNameOf);
  return listNames(names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} others`] : names);
}

/** Everyone in it but you. */
export const othersIn = ({ from, to }: Pick<FeedbackItem, "from" | "to">): Someone[] =>
  [from, ...to].filter((who) => !who.isYou);

/** Their picture; the app's sign for Cadence itself. */
export function SomeonePicture({ who, size }: { who: Someone; size: number }): JSX.Element {
  return who.person === null ? (
    <Avatar size={size} symbol={symbols.phone} />
  ) : (
    <Avatar size={size} name={who.person.name} />
  );
}
