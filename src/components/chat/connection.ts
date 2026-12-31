import { StreamChat, type Channel } from "stream-chat";

import type { Id } from "@convex/_generated/dataModel";

import { ChatFeed, toMessage, type ChatMessage, type ChatView } from "./feed";

/** Answers from convex/stream.ts → `connect`. Null: chats aren't switched on. */
export type Pass = { key: string; token: string; userId: Id<"users"> } | null;

export type ConnectionState = {
  status: "connecting" | "ready" | "off" | "failed";
  /** Each chat, by its id on Stream. */
  feeds: ReadonlyMap<string, ChatFeed>;
};

const START: ConnectionState = { status: "connecting", feeds: new Map() };
const CHAT_TYPE = "messaging";
/** Stream's most in one answer. */
const PAGE = 30;
/** Messages loaded with each chat, so opening one shows it at once. */
const MESSAGES = 30;
const WAITS = [1000, 2000, 4000, 8000, 15_000, 30_000];

/**
 * The signed-in person's one line to Stream, open while the app is on the screen. It keeps trying
 * until it's there, and closes while the app is away (the free plan counts open ones), when pushes
 * say what's new instead.
 */
export class ChatConnection {
  private state = START;
  private listeners = new Set<() => void>();
  /** Every chat as it is now, made again when one of them changes. */
  private all: ReadonlyMap<string, ChatView> = new Map();
  private client: StreamChat | null = null;
  private stops: (() => void)[] = [];
  /** Goes up with each start and stop, so what an old one was waiting for does nothing. */
  private run = 0;
  private isActive = true;
  private wanted: readonly string[] = [];
  private loading: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private getPass: () => Promise<Pass>) {}

  get = (): ConnectionState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(next: Partial<ConnectionState>): void {
    this.state = { ...this.state, ...next };
    this.look();
  }
  /** What every chat looks like, by its id on Stream (the list, the tab's dot). */
  views = (): ReadonlyMap<string, ChatView> => this.all;
  private look = (): void => {
    this.all = new Map([...this.state.feeds].map(([id, feed]) => [id, feed.get()]));
    for (const listener of this.listeners) listener();
  };

  start = (): (() => void) => {
    const run = ++this.run;
    void this.connect(run);
    return () => {
      this.run += 1;
      clearTimeout(this.timer);
      for (const stop of this.stops) stop();
      this.stops = [];
      for (const feed of this.state.feeds.values()) feed.stop();
      void this.client?.disconnectUser().catch(() => undefined);
      this.client = null;
      this.loading = null;
      this.set(START);
    };
  };

  private async connect(run: number): Promise<void> {
    for (let tries = 0; run === this.run; tries++) {
      let client: StreamChat | null = null;
      try {
        const first = await this.getPass();
        if (run !== this.run) return;
        if (first === null) {
          this.set({ status: "off" });
          return;
        }
        client = new StreamChat(first.key, {
          // A phone's connection can be slow; Stream gives up after 3 seconds otherwise.
          client: { axiosRequestConfig: { timeout: 15_000 } },
        });
        let pass: Pass = first;
        await client.connectUser({ id: first.userId }, async () => {
          // The first is new; each one after that is asked for when it runs out.
          const mine = pass ?? (await this.getPass());
          pass = null;
          if (mine === null) throw new Error("Chats aren't switched on.");
          return mine.token;
        });
        if (run !== this.run) {
          void client.disconnectUser().catch(() => undefined);
          return;
        }
        this.client = client;
        // Stream keeps votes and replies up to date only when asked to.
        client.polls.registerSubscriptions();
        client.threads.registerSubscriptions();
        this.listen(client);
        await this.load();
        if (run === this.run && !this.isActive) void client.closeConnection();
        return;
      } catch (error) {
        console.warn("Couldn't connect to chats", error);
        void client?.disconnectUser().catch(() => undefined);
        if (run !== this.run) return;
        for (const stop of this.stops) stop();
        this.stops = [];
        this.client = null;
        if (this.state.status !== "ready") this.set({ status: "failed" });
        const wait = WAITS[Math.min(tries, WAITS.length - 1)];
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }

  private listen(client: StreamChat): void {
    const heard = client.on((event) => {
      // Added to a chat, or back after a gap: load them again.
      if (
        event.type === "notification.added_to_channel" ||
        event.type === "notification.message_new" ||
        event.type === "connection.recovered"
      ) {
        void this.load().catch(() => undefined);
      }
      if (event.type === "connection.recovered") {
        for (const feed of this.state.feeds.values()) feed.retryAll();
      }
    });
    this.stops.push(() => heard.unsubscribe());
  }

  /** Reads every chat you're in, one page at a time. Asked for again meanwhile, it's the same one. */
  private load(): Promise<void> {
    this.loading ??= this.readAll().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async readAll(): Promise<void> {
    const { client } = this;
    if (client === null || client.userId === undefined) return;
    const me = client.userId as Id<"users">;
    const channels: Channel[] = [];
    for (;;) {
      const page = await client.queryChannelsAndHydrate({
        filter_conditions: { type: CHAT_TYPE, members: { $in: [me] } },
        sort: [{ field: "last_message_at", direction: -1 }],
        limit: PAGE,
        offset: channels.length,
        message_limit: MESSAGES,
        member_limit: 100,
        state: true,
        watch: true,
        presence: true,
      });
      channels.push(...page);
      if (page.length < PAGE) break;
    }
    if (client !== this.client) return;
    const feeds = new Map<string, ChatFeed>();
    for (const channel of channels) {
      if (channel.id === undefined) continue;
      const old = this.state.feeds.get(channel.id);
      // The same one unless you were taken out and added back.
      if (old?.channel === channel) feeds.set(channel.id, old);
      else {
        const feed = new ChatFeed(channel, me);
        feed.subscribe(this.look);
        feeds.set(channel.id, feed);
      }
    }
    for (const [id, feed] of this.state.feeds) if (feeds.get(id) !== feed) feed.stop();
    this.set({ status: "ready", feeds });
    this.findMissing();
  }

  /** The chats the server says you're in. One Stream doesn't have yet is looked for again. */
  want(ids: readonly string[]): void {
    this.wanted = ids;
    this.findMissing();
  }
  private findMissing(tries = 0): void {
    clearTimeout(this.timer);
    const isMissing = () => this.wanted.some((id) => !this.state.feeds.has(id));
    if (this.state.status !== "ready" || !isMissing() || tries >= WAITS.length) return;
    const { run } = this;
    this.timer = setTimeout(() => {
      if (run !== this.run) return;
      void this.load()
        .catch(() => undefined)
        .then(() => {
          if (run === this.run) this.findMissing(tries + 1);
        });
    }, WAITS[tries]);
  }

  /** The app came to the screen, or left it. */
  setActive(isActive: boolean): void {
    if (this.isActive === isActive) return;
    this.isActive = isActive;
    const { client } = this;
    if (client === null) return;
    if (!isActive) {
      void client.closeConnection().catch(() => undefined);
      return;
    }
    const opened = client.openConnection();
    void Promise.resolve(opened)
      .then(() => this.load())
      .then(() => {
        for (const feed of this.state.feeds.values()) feed.retryAll();
      })
      .catch(() => undefined);
  }

  /** Messages with these words, the newest first, in the chats you're in. */
  async search(words: string): Promise<{ streamId: string; message: ChatMessage }[]> {
    const { client } = this;
    if (client === null || client.userId === undefined) return [];
    const { results } = await client.search({
      payload: {
        filter_conditions: { type: CHAT_TYPE, members: { $in: [client.userId] } },
        query: words,
        limit: 30,
      },
    });
    return results.flatMap(({ message }) => {
      const streamId = message?.cid.split(":")[1];
      if (message === undefined || streamId === undefined) return [];
      return [{ streamId, message: toMessage(message as never) }];
    });
  }
}
