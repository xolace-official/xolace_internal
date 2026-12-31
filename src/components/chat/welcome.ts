import type { Id } from "@convex/_generated/dataModel";

import type { ChatMessage } from "./feed";

/** Who the welcome is from. Nobody on Stream or on the team has this id. */
export const CADENCE = "cadence" as Id<"users">;

/** Between two stars is bold. */
const words = (name: string, team: string): string => `*Hello ${name}, welcome to ${team}*

This is Cadence: one place where your team plans its work, talks about it and gets it done.

*Board:* what the team is building, and what's due this week.

*Tasks:* your own work. Each task has one owner and one deadline, and it's done once someone has checked it.

*Talks:* chats like this one, and meeting notes you can turn into tasks.

*Logs:* a few lines each working day: what you did, and what's next.

*Profile:* your account, your team, and a place to send feedback.

*Why it matters:* everyone sees the same picture. Nothing gets forgotten, nobody has to chase, and good work gets noticed.

Say hello to the team below. Only you can see this message.`;

/** Written words cut where the bold ones start and end. */
export function splitBold(text: string): { text: string; isBold: boolean }[] {
  return text
    .split("*")
    .map((part, i) => ({ text: part, isBold: i % 2 === 1 }))
    .filter((part) => part.text !== "");
}

/**
 * Cadence's welcome, in the team's own chat: each person's own, with their name in it, so it's made
 * here and never sent to Stream, where everyone would get it.
 */
export function welcomeMessage(name: string, team: string, at: number): ChatMessage {
  const plain = (one: string) => one.replaceAll("*", "").trim();
  const text = words(plain(name), plain(team));
  return {
    id: "welcome",
    from: CADENCE,
    at,
    text,
    words: text.replaceAll("*", "").replace(/\s+/g, " "),
    photo: null,
    voice: null,
    file: null,
    taskId: null,
    poll: null,
    replies: 0,
    event: null,
    answers: null,
    reactions: [],
    isDeleted: false,
    isEdited: false,
    isPinned: false,
    state: "sent",
  };
}

/** The messages with the welcome in its place by time, once that part of the chat is loaded. */
export function withWelcome(
  messages: readonly ChatMessage[],
  welcome: ChatMessage | null,
  { isAll, hasNewer }: { isAll: boolean; hasNewer: boolean }
): readonly ChatMessage[] {
  if (welcome === null) return messages;
  // Newest first: it goes before the first one that's older.
  const older = messages.findIndex(({ at }) => at <= welcome.at);
  if (older === -1 && !isAll) return messages;
  if (older === 0 && hasNewer) return messages;
  const place = older === -1 ? messages.length : older;
  return [...messages.slice(0, place), welcome, ...messages.slice(place)];
}
