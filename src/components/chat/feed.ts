import {
  formatMessage,
  nsToMs,
  type Attachment,
  type Channel,
  type LocalMessage,
  type MessageResponse,
  type Poll as StreamPoll,
  type StreamChat,
  type Thread,
} from "stream-chat";

import type { Id } from "@convex/_generated/dataModel";
import { REACTIONS, type ChatEvent, type Reaction } from "@convex/lib/validators";

/**
 * What the screens read of one chat on Stream: plain views, made again whenever something changes in
 * it, so React sees a new one each time. Nothing outside this folder's `feed` and `connection` files
 * knows Stream's own shapes.
 */

declare module "stream-chat" {
  // Ours, kept with a message or a file (convex/lib/stream.ts reads the same).
  interface CustomMessageData {
    taskId?: string;
    event?: ChatEvent;
  }
  interface CustomAttachmentData {
    duration?: number;
    waveform_data?: number[];
  }
}

export type Photo = { uri: string; width: number; height: number };
export type Voice = { uri: string; seconds: number; bars: readonly number[] };
export type ChatFile = { url: string; name: string; type: string; bytes: number | null };

/** A question everyone in the chat answers by tapping. */
export type Poll = {
  id: string;
  question: string;
  options: readonly {
    id: string;
    text: string;
    votes: number;
    isMine: boolean;
    /** The last few who chose it. */
    voters: readonly Id<"users">[];
  }[];
  /** People may choose more than one. */
  isMany: boolean;
  isClosed: boolean;
};

export type ChatMessage = {
  id: string;
  from: Id<"users">;
  at: number;
  text: string;
  /** What it says in a line: its words, or "Photo". */
  words: string;
  photo: Photo | null;
  voice: Voice | null;
  file: ChatFile | null;
  taskId: string | null;
  poll: Poll | null;
  /** Replies kept apart from the chat, on a page of their own. */
  replies: number;
  /** Something done rather than written: made, added, taken out, left. */
  event: ChatEvent | null;
  /** The message it replies to. */
  answers: { id: string; from: Id<"users">; at: number; words: string } | null;
  reactions: readonly { userId: Id<"users">; as: Reaction }[];
  isDeleted: boolean;
  isEdited: boolean;
  isPinned: boolean;
  state: "sending" | "failed" | "sent";
};

/** How far someone else in the chat has got: everything up to these times. */
export type Reader = { userId: Id<"users">; readAt: number; deliveredAt: number };

export type ChatView = {
  /** In a thread: the message it's about. */
  parent: ChatMessage | null;
  /** The newest first. */
  messages: readonly ChatMessage[];
  /** Nothing older is left to load. */
  isAll: boolean;
  /** The first ones are still loading. */
  isLoading: boolean;
  /** Looking at an older part, after a jump: there are newer ones than those here. */
  hasNewer: boolean;
  /** The last one pinned. */
  pinned: ChatMessage | null;
  readers: readonly Reader[];
  typing: readonly Id<"users">[];
  /** The newest there is, whatever part is loaded. */
  last: ChatMessage | null;
  unread: number;
  /** People here now. */
  online: readonly Id<"users">[];
  /** When someone was last here, by person. */
  lastHere: Readonly<Record<string, number>>;
};

const ms = (at: number | undefined): number => (at === undefined ? 0 : nsToMs(at));
const person = (id: string | undefined) => (id ?? "") as Id<"users">;

const web = (url: string | undefined): string | null =>
  url !== undefined && /^https:\/\//i.test(url) ? url : null;

function partsOf(attachments: readonly Attachment[] | undefined) {
  const [one] = attachments ?? [];
  const custom = one?.custom;
  const picture = one?.type === "image" ? web(one.image_url) : null;
  const url = web(one?.asset_url);
  const voice = one?.type === "voiceRecording" && url !== null;
  return {
    photo:
      picture === null
        ? null
        : { uri: picture, width: one.original_width ?? 1, height: one.original_height ?? 1 },
    voice: voice
      ? { uri: url, seconds: custom?.duration ?? 0, bars: custom?.waveform_data ?? [] }
      : null,
    file:
      url === null || voice
        ? null
        : {
            url,
            name: one.title ?? "File",
            type: custom?.mime_type ?? "",
            bytes: custom?.file_size ?? null,
          },
  };
}

type Kind = Pick<ChatMessage, "text" | "photo" | "voice" | "file" | "taskId" | "poll">;
const NOTHING: Kind = { text: "", photo: null, voice: null, file: null, taskId: null, poll: null };
const lineOf = ({ text, photo, voice, file, taskId, poll }: Kind): string => {
  if (text !== "") return text;
  if (poll !== null) return `Poll: ${poll.question}`;
  if (photo !== null) return "Photo";
  if (voice !== null) return "Voice note";
  if (file !== null) return file.name;
  return taskId === null ? "" : "A task";
};

/** What a poll says, from Stream's answer or from its live state. */
function toPoll(id: string, state: StreamPoll["data"], me?: string): Poll {
  return {
    id,
    question: state.name,
    options: state.options.map((option) => ({
      id: option.id,
      text: option.text,
      votes: state.vote_counts_by_option?.[option.id] ?? 0,
      isMine: state.ownVotesByOptionId[option.id] !== undefined,
      voters: (state.latest_votes_by_option?.[option.id] ?? []).flatMap((vote) => {
        const voter = vote.user_id ?? vote.user?.id;
        return voter === undefined || voter === me ? [] : [person(voter)];
      }),
    })),
    isMany: !state.enforce_unique_vote,
    isClosed: state.is_closed === true,
  };
}

/** A message's id is made on the phone, so sending it twice still makes one. */
const newId = () =>
  "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16)
  );

const views = new WeakMap<object, ChatMessage>();

export function toMessage(message: LocalMessage): ChatMessage {
  const known = views.get(message);
  if (known !== undefined) return known;
  const isDeleted = message.type === "deleted" || message.deleted_at !== undefined;
  const kind: Kind = isDeleted
    ? NOTHING
    : {
        poll: null, // the feed adds it: it changes apart from the message

        text: message.text ?? "",
        ...partsOf(message.attachments),
        taskId: message.custom?.taskId ?? null,
      };
  const quoted = message.quoted_message;
  const isGone = quoted?.type === "deleted" || quoted?.deleted_at !== undefined;
  const view: ChatMessage = {
    id: message.id,
    from: person(message.user?.id ?? message.user_id),
    at: ms(message.created_at),
    ...kind,
    words: isDeleted
      ? "Deleted message"
      : lineOf(kind) || (message.poll === undefined ? "" : `Poll: ${message.poll.name}`),
    replies: message.reply_count ?? 0,
    event: message.type === "system" ? (message.custom?.event ?? null) : null,
    answers:
      quoted === undefined || isDeleted
        ? null
        : {
            id: quoted.id,
            from: person(quoted.user?.id),
            at: ms(quoted.created_at),
            words: isGone
              ? "Deleted message"
              : lineOf({
                  ...NOTHING,
                  text: quoted.text ?? "",
                  ...partsOf(quoted.attachments),
                  taskId: quoted.custom?.taskId ?? null,
                }),
          },
    reactions: isDeleted
      ? []
      : (message.latest_reactions ?? []).flatMap(({ type, user, user_id: id }) =>
          (REACTIONS as readonly string[]).includes(type)
            ? [{ userId: person(user?.id ?? id), as: type as Reaction }]
            : []
        ),
    isDeleted,
    isEdited: message.message_text_updated_at !== undefined && !isDeleted,
    isPinned: message.pinned === true,
    state:
      message.status === "failed" || message.type === "error"
        ? "failed"
        : message.status === "sending"
          ? "sending"
          : "sent",
  };
  views.set(message, view);
  return view;
}

/** Something to send. A file is on the phone still: it's uploaded first. */
export type Outgoing = {
  text?: string;
  taskId?: Id<"tasks">;
  photo?: Photo & { type: string };
  voice?: Voice & { type: string };
  file?: { uri: string; name: string; type: string; bytes: number | null };
  /** A poll made already (`makePoll`). */
  pollId?: string;
  replyTo?: ChatMessage;
};

export class ChatFeed {
  private view: ChatView;
  private listeners = new Set<() => void>();
  private stops: (() => void)[] = [];
  private isQueued = false;
  /** Photos, voice notes and files on their way up: Stream doesn't know of them yet. */
  private uploads = new Map<string, { message: ChatMessage; run: () => Promise<void> }>();
  /** A sent photo or voice note keeps showing from the phone: it's there already. */
  private onPhone = new Map<string, string>();
  /** Everything there when the chat was opened, or shown since: only what arrives after pops in. */
  private settled: Set<string> | null = null;
  /** The polls it follows, for their votes. */
  private polls = new Set<string>();
  /** The same feed for a chat and for the replies to one message: only where they're kept differs. */
  private source: Pick<Thread, "messagePaginator" | "messageOperations">;
  /** Kept apart from the chat, which won't give it once you've been taken out of it. */
  private client: StreamChat;
  /** The threads opened so far, by the message each is about. */
  private threads = new Map<string, ChatFeed>();

  constructor(
    readonly channel: Channel,
    private me: Id<"users">,
    private thread: Thread | null = null
  ) {
    this.client = channel.getClient();
    this.source = thread ?? channel;
    this.view = this.make();
    const changed = () => this.changed();
    this.stops.push(
      channel.state.subscribe(changed),
      this.source.messagePaginator.state.subscribe(changed),
      this.source.messagePaginator.aggregateState.subscribe(changed),
      channel.pinnedMessagesPaginator.state.subscribe(changed),
      ...(thread === null ? [] : [thread.state.subscribe(changed)])
    );
  }

  get = (): ChatView => this.view;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Several changes at once make one new view. */
  changed(): void {
    if (this.isQueued) return;
    this.isQueued = true;
    queueMicrotask(() => {
      this.isQueued = false;
      this.view = this.make();
      for (const listener of this.listeners) listener();
    });
  }

  stop(): void {
    for (const stop of this.stops) stop();
    this.stops = [];
    this.listeners.clear();
    for (const thread of this.threads.values()) thread.stop();
    this.threads.clear();
  }

  private make(): ChatView {
    const { state, pinnedMessagesPaginator } = this.channel;
    const { messagePaginator } = this.source;
    const parentId = this.thread?.id;
    const { read, typing, members, watchers } = state.getLatestValue();
    const { items, hasMoreTail, hasMoreHead } = messagePaginator.state.getLatestValue();
    const known = new Set((items ?? []).map((item) => item.id));
    for (const id of known) this.uploads.delete(id);
    const waiting = [...this.uploads.values()].map(({ message }) => message);
    // Stream's go from the oldest to the newest; one still going up is always newest.
    const messages = [...(items ?? []).map((item) => this.see(item)), ...waiting].reverse();
    const { latestMessage } = messagePaginator.aggregateState.getLatestValue();
    const others = Object.values(members).filter(({ user_id: id }) => id !== this.me);
    const pins = (pinnedMessagesPaginator.state.getLatestValue().items ?? [])
      .filter((message) => message.type !== "deleted")
      .sort((a, b) => (b.pinned_at ?? 0) - (a.pinned_at ?? 0));
    const lastHere: Record<string, number> = {};
    for (const { user_id: id, user } of others) {
      if (id !== undefined) lastHere[id] = ms(user?.last_active);
    }
    return {
      parent:
        this.thread === null ? null : this.see(this.thread.state.getLatestValue().parentMessage),
      messages,
      isAll: items !== undefined && !hasMoreTail,
      isLoading: items === undefined,
      hasNewer: items !== undefined && hasMoreHead,
      pinned: pins.length === 0 ? null : this.see(pins[0]),
      readers: others.flatMap(({ user_id: id }) => {
        if (id === undefined) return [];
        const readAt = ms(read[id]?.last_read);
        return [
          {
            userId: person(id),
            readAt,
            deliveredAt: Math.max(readAt, ms(read[id]?.last_delivered_at)),
          },
        ];
      }),
      typing: Object.entries(typing)
        .filter(([id, event]) => id !== this.me && (event.parent_id ?? undefined) === parentId)
        .map(([id]) => person(id)),
      last: waiting.at(-1) ?? (latestMessage === null ? null : this.see(latestMessage)),
      unread: this.thread === null ? state.unreadCount : 0,
      online: others.flatMap(({ user_id: id, user }) =>
        // Either will do: two people opening the app at once can miss the first.
        id !== undefined && (user?.online === true || watchers[id] !== undefined)
          ? [person(id)]
          : []
      ),
      lastHere,
    };
  }

  private see(message: LocalMessage): ChatMessage {
    let seen = toMessage(message);
    const poll = this.pollOf(message);
    if (poll !== null && !seen.isDeleted) seen = { ...seen, poll, words: `Poll: ${poll.question}` };
    const uri = this.onPhone.get(seen.id);
    if (uri === undefined) return seen;
    return {
      ...seen,
      photo: seen.photo === null ? null : { ...seen.photo, uri },
      voice: seen.voice === null ? null : { ...seen.voice, uri },
    };
  }

  /** A message's poll as it is now, and hears of its votes from here on. */
  private pollOf({ poll_id: id }: LocalMessage): Poll | null {
    if (id === undefined || id === "") return null;
    const poll = this.client.polls.fromState(id);
    if (poll === undefined) return null;
    if (!this.polls.has(id)) {
      this.polls.add(id);
      let isFirst = true;
      this.stops.push(
        poll.state.subscribe(() => {
          // It answers at once with what it is, which is no change.
          if (!isFirst) this.changed();
          isFirst = false;
        })
      );
    }
    return toPoll(id, poll.data, this.me);
  }

  /** The replies to one message, as a chat of their own. Null: the message isn't loaded. */
  threadOf(messageId: string): ChatFeed | null {
    const known = this.threads.get(messageId);
    if (known !== undefined) return known;
    const parentMessage = this.find(messageId);
    if (parentMessage === undefined) return null;
    const { channel } = this;
    // Stream passes new replies on only to the threads it holds itself.
    const thread = this.client.threads.ensure({ channel, parentMessage });
    const feed = new ChatFeed(channel, this.me, thread);
    this.threads.set(messageId, feed);
    return feed;
  }

  /** The chat is open on the screen: call what it answers with once it's left. */
  open(): () => void {
    const release = (this.thread ?? this.channel).activate();
    this.settled = new Set(this.view.messages.map(({ id }) => id));
    return () => {
      this.settled = null;
      release();
      this.stoppedTyping();
      // Back to the newest, so opening it again starts there.
      if (this.view.hasNewer) void this.toNewest();
    };
  }

  /** Whether a message has just arrived, so it pops in. True once for each. */
  arrives({ id, at }: ChatMessage): boolean {
    if (this.settled === null || this.settled.has(id)) return false;
    this.settled.add(id);
    // An older one, loaded by scrolling back, is only new to the phone.
    return Date.now() - at < 10_000;
  }

  older(): void {
    const { messagePaginator } = this.source;
    const { hasMoreTail, isLoading } = messagePaginator.state.getLatestValue();
    if (hasMoreTail && !isLoading) void messagePaginator.toTail().catch(() => undefined);
  }
  newer(): void {
    const { messagePaginator } = this.source;
    const { hasMoreHead, isLoading } = messagePaginator.state.getLatestValue();
    if (hasMoreHead && !isLoading) void messagePaginator.toHead().catch(() => undefined);
  }
  /** False when it can't be shown: it isn't there any more, or is from before you were added. */
  async goTo(messageId: string): Promise<boolean> {
    return await this.source.messagePaginator.jumpToMessage(messageId).catch(() => false);
  }
  async toNewest(): Promise<void> {
    await this.source.messagePaginator.jumpToTheLatestMessage().catch(() => false);
  }

  markRead(): void {
    if (this.view.unread > 0) void this.channel.markRead().catch(() => undefined);
  }
  typed(): void {
    void this.channel.keystroke(this.thread?.id).catch(() => undefined);
  }
  stoppedTyping(): void {
    void this.channel.stopTyping(this.thread?.id).catch(() => undefined);
  }

  /** Shows at once. What goes wrong is said on the message itself, with a way to try again. */
  send(out: Outgoing): void {
    const id = newId();
    const { photo, voice, file } = out;
    if (photo === undefined && voice === undefined && file === undefined) {
      void this.post(id, out, []).catch(() => undefined);
      return;
    }
    const kind: Kind = {
      ...NOTHING,
      text: out.text ?? "",
      photo: photo ?? null,
      voice: voice ?? null,
      file:
        file === undefined
          ? null
          : { url: "", name: file.name, type: file.type, bytes: file.bytes },
    };
    const { replyTo } = out;
    const message: ChatMessage = {
      id,
      from: this.me,
      at: Date.now(),
      ...kind,
      words: lineOf(kind),
      replies: 0,
      event: null,
      answers:
        replyTo === undefined
          ? null
          : { id: replyTo.id, from: replyTo.from, at: replyTo.at, words: replyTo.words },
      reactions: [],
      isDeleted: false,
      isEdited: false,
      isPinned: false,
      state: "sending",
    };
    let sent: Attachment | undefined;
    const run = async () => {
      this.setUpload(id, "sending");
      try {
        // Once it's up it stays up: trying again only sends the message.
        sent ??= await this.upload(out);
      } catch {
        this.setUpload(id, "failed");
        return;
      }
      const local = photo?.uri ?? voice?.uri;
      if (local !== undefined) this.onPhone.set(id, local);
      await this.post(id, out, [sent]).catch(() => undefined);
    };
    this.uploads.set(id, { message, run });
    void run();
  }

  private setUpload(id: string, state: "sending" | "failed"): void {
    const upload = this.uploads.get(id);
    if (upload === undefined) return;
    upload.message = { ...upload.message, state };
    this.changed();
  }

  private async upload({ photo, voice, file }: Outgoing): Promise<Attachment> {
    const up = async (one: { uri: string; name: string; type: string }, isImage = false) => {
      const form = { file: one };
      const answer = isImage
        ? await this.channel.uploadImage(form)
        : await this.channel.uploadFile(form);
      if (answer.file === undefined) throw new Error("The upload didn't finish.");
      return answer.file;
    };
    if (photo !== undefined) {
      const { uri, type, width, height } = photo;
      const name = `photo.${type.split("/")[1] ?? "jpeg"}`;
      return {
        type: "image",
        image_url: await up({ uri, name, type }, true),
        original_width: Math.round(width),
        original_height: Math.round(height),
        custom: {},
      };
    }
    if (voice !== undefined) {
      const { uri, type, seconds, bars } = voice;
      return {
        type: "voiceRecording",
        asset_url: await up({ uri, name: "voice-note.m4a", type }),
        title: "Voice note",
        custom: { mime_type: type, duration: seconds, waveform_data: [...bars] },
      };
    }
    if (file === undefined) throw new Error("Nothing to upload.");
    const { bytes, ...one } = file;
    return {
      type: "file",
      asset_url: await up(one),
      title: file.name,
      custom: { mime_type: file.type, ...(bytes === null ? {} : { file_size: bytes }) },
    };
  }

  private async post(id: string, out: Outgoing, attachments: Attachment[]): Promise<void> {
    const { channel, view, thread } = this;
    // Sent from an older part of the chat: it shows at the end, so go there first.
    if (view.hasNewer) await this.toNewest();
    const { replyTo, taskId, pollId } = out;
    const quoted = replyTo === undefined ? undefined : this.find(replyTo.id);
    const message = {
      id,
      cid: channel.cid,
      type: "regular",
      text: out.text ?? "",
      attachments,
      custom: taskId === undefined ? {} : { taskId },
      user: this.client.user,
      mentioned_users: [],
      latest_reactions: [],
      own_reactions: [],
      ...(thread === null ? {} : { parent_id: thread.id }),
      ...(pollId === undefined ? {} : { poll_id: pollId }),
      ...(replyTo === undefined ? {} : { quoted_message_id: replyTo.id, quoted_message: quoted }),
    } as unknown as MessageResponse;
    // Said outright: left out, it counts as already received, and a failure is never shown.
    const localMessage: LocalMessage = { ...formatMessage(message), status: "sending" };
    await this.source.messageOperations.send({ localMessage });
  }

  private find(id: string): LocalMessage | undefined {
    const parent = this.thread?.state.getLatestValue().parentMessage;
    return parent?.id === id ? parent : this.source.messagePaginator.getItem(id);
  }

  /** Tries again to send one that didn't go. */
  retry(id: string): void {
    const upload = this.uploads.get(id);
    if (upload !== undefined) {
      void upload.run();
      return;
    }
    const localMessage = this.find(id);
    if (localMessage?.status !== "failed") return;
    void this.source.messageOperations.retry({ localMessage }).catch(() => undefined);
  }
  /** Back online: everything that didn't go, in the order it was written. */
  retryAll(): void {
    for (const { id, state } of [...this.view.messages].reverse()) {
      if (state === "failed") this.retry(id);
    }
  }
  /** Gives up on one that didn't go. */
  forget(id: string): void {
    if (this.uploads.delete(id)) this.changed();
    else this.source.messagePaginator.removeItem({ id });
  }

  /** The same reaction again takes it back. One each. */
  async react(message: ChatMessage, as: Reaction): Promise<void> {
    const mine = message.reactions.find(({ userId }) => userId === this.me)?.as;
    const { messageOperations } = this.source;
    if (mine === as) await messageOperations.deleteReaction({ messageId: message.id, type: as });
    else {
      await messageOperations.addReaction({
        messageId: message.id,
        reaction: { type: as },
        options: { enforce_unique: true },
      });
    }
  }
  async edit(id: string, text: string): Promise<void> {
    const message = this.find(id);
    if (message === undefined) throw new Error("That message isn't there any more.");
    await this.source.messageOperations.update({ localMessage: { ...message, text } });
  }
  /** Takes back a message of yours, for everyone. */
  async remove(id: string): Promise<void> {
    const message = this.find(id);
    if (message === undefined) throw new Error("That message isn't there any more.");
    await this.source.messageOperations.delete({ localMessage: message });
  }
  /** Asks everyone in the chat something. It's sent once Stream has it. */
  async ask(question: string, options: readonly string[], isMany: boolean): Promise<void> {
    const poll = await this.client.polls.createPoll({
      name: question,
      options: options.map((text) => ({ text })),
      enforce_unique_vote: !isMany,
    });
    if (poll === undefined) throw new Error("The poll didn't go.");
    this.send({ pollId: poll.id });
  }
  /** Chooses an answer, or takes that back. With one answer each, another one replaces it. */
  async vote(message: ChatMessage, optionId: string): Promise<void> {
    const poll = this.client.polls.fromState(message.poll?.id ?? "");
    if (poll === undefined || poll.data.is_closed) return;
    const mine = poll.data.ownVotesByOptionId[optionId];
    if (mine === undefined) await poll.castVote(optionId, message.id);
    else await poll.removeVote(mine.id, message.id);
  }
  /** Whoever asked: nobody can answer it any more. */
  async endPoll(pollId: string): Promise<void> {
    await this.client.polls.fromState(pollId)?.close();
  }

  async pin(id: string, isPinned: boolean): Promise<void> {
    const client = this.client;
    await (isPinned ? client.pinMessage({ id }) : client.unpinMessage({ id }));
  }
}

/** How far one of your messages has got, for its ticks: everyone else has to have it. */
export type Receipt = "sending" | "failed" | "sent" | "delivered" | "read";
export function receiptOf({ state, at }: ChatMessage, readers: readonly Reader[]): Receipt {
  if (state !== "sent") return state;
  if (readers.length === 0) return "sent";
  if (readers.every(({ readAt }) => readAt >= at)) return "read";
  return readers.every(({ deliveredAt }) => deliveredAt >= at) ? "delivered" : "sent";
}
