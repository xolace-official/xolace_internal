import type { Id } from "@convex/_generated/dataModel";

import type { ChatMessage } from "./feed";

/** Who the welcome is from. Nobody on Stream or on the team has this id. */
export const CADENCE = "cadence" as Id<"users">;

/** Between two stars is bold. */
const words = (name: string, team: string): string => `*Hello ${name}, welcome to ${team}*

This is Talks, where your team talks and decides things together. Everyone on the team is in this chat, so whatever matters to all of you belongs here.

*Say it your way:* write, hold the microphone for a voice note, or send photos and files. Swipe a message to reply to it, or hold it to react.

*Decide together:* ask a poll and everyone votes with a tap. Use a thread to go deeper without filling the chat.

*Turn words into work:* hold a message to make it a task, for one person, several people or the whole team.

*Meeting notes:* write down what you talked about, point by point. Whatever isn't settled waits under Bring up next time.

*Kept in the team:* messages can't be shared out of Cadence, and screenshots are off.

*Why it matters:* good ideas and decisions get lost when they're spread over calls and other apps. Here they stay in one place, everyone hears the same thing, and what you agree on gets done.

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
