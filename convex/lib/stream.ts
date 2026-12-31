import { env } from "../_generated/server";

/**
 * Talking to Stream (getstream.io), which carries the messages of the chats. It's told as little as
 * it can be: people and chats are only ids there, never a name, an email or a picture. Who is in a
 * chat is decided here and copied to Stream (convex/stream.ts); nobody can change it from the app.
 */

const BASE = "https://chat.stream-io-api.com/api/v2";
/** The one kind of chat Cadence uses. */
export const CHAT_TYPE = "messaging";
/** Who Stream thinks made every chat: nobody's account, as whoever made one always keeps a way in. */
export const STREAM_OWNER = "cadence";
/** How long a phone's key to Stream works before it has to ask for another. */
const TOKEN_MINUTES = 60;

/** Both settings are on the deployment (see .env.example). Without them there are no chats. */
export const streamIsOn = (): boolean => Boolean(env.STREAM_API_KEY && env.STREAM_API_SECRET);

function secrets(): { key: string; secret: string } {
  const { STREAM_API_KEY: key, STREAM_API_SECRET: secret } = env;
  if (!key || !secret) throw new Error("Stream isn't set up on this deployment.");
  return { key, secret };
}

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const keyFor = async (secret: string, use: "sign" | "verify") =>
  await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [use]
  );

async function sign(claims: Record<string, unknown>): Promise<string> {
  const encode = (part: unknown) => toBase64Url(new TextEncoder().encode(JSON.stringify(part)));
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  const key = await keyFor(secrets().secret, "sign");
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

/** What lets one person's phone into Stream, as them and nobody else. */
export async function personToken(userId: string): Promise<{ key: string; token: string }> {
  const now = Math.floor(Date.now() / 1000);
  return {
    key: secrets().key,
    // A few seconds back, in case Stream's clock is behind.
    token: await sign({ user_id: userId, iat: now - 5, exp: now + TOKEN_MINUTES * 60 }),
  };
}

/** Whether a call to /stream really is Stream's: the body, signed with our secret. */
export async function isFromStream(body: ArrayBuffer, signature: string | null): Promise<boolean> {
  if (signature === null || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  return await crypto.subtle.verify("HMAC", await keyFor(secrets().secret, "verify"), bytes, body);
}

export class StreamError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** Calls Stream as the server, which may do everything. Throws a `StreamError` when it refuses. */
export async function callStream<T>(
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: unknown,
  query: Record<string, string> = {}
): Promise<T> {
  const params = new URLSearchParams({ ...query, api_key: secrets().key });
  const response = await fetch(`${BASE}${path}?${params.toString()}`, {
    method,
    headers: {
      Authorization: await sign({ server: true }),
      "stream-auth-type": "jwt",
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) {
    // Stream's own words, never the address, which has the key in it.
    throw new StreamError(
      response.status,
      `Stream answered ${response.status} to ${path}: ${text}`
    );
  }
  return JSON.parse(text) as T;
}

/** A time from Stream, in milliseconds: it sends nanoseconds, or a date as words. */
export function streamTime(value: unknown): number {
  if (typeof value === "number") return value > 1e16 ? Math.floor(value / 1e6) : value;
  return typeof value === "string" ? Date.parse(value) : NaN;
}

/** What the server reads of a message. Our own fields sit in `custom`, or beside the rest. */
export type StreamMessage = {
  id: string;
  type?: string;
  text?: string;
  created_at?: unknown;
  user?: { id?: string } | null;
  attachments?: { type?: string }[];
  poll?: { name?: string } | null;
  custom?: Record<string, unknown>;
  taskId?: unknown;
};

/** The task a message shows, if it shows one. */
export function taskOf({ custom, taskId }: StreamMessage): string | undefined {
  const id = custom?.taskId ?? taskId;
  return typeof id === "string" ? id : undefined;
}

/** What a message without words says instead. */
export function kindOf({ attachments, poll }: StreamMessage): string {
  if (poll?.name !== undefined) return `Poll: ${poll.name}`;
  const type = attachments?.[0]?.type;
  if (type === "image") return "Photo";
  if (type === "voiceRecording") return "Voice note";
  return type === undefined ? "" : "File";
}

/**
 * What people may do in a chat they're in, and nothing else anywhere: not make a chat, change who is
 * in one, look people up, or write to someone. Changing this means raising `SETUP_VERSION`. Stream
 * refuses a name it doesn't know, so `setUp` asks for its list first and leaves those out.
 */
export const MEMBER_GRANTS = [
  "add-links",
  "cast-vote",
  "create-attachment",
  "create-message",
  "create-reaction",
  "create-reply",
  "delete-attachment-owner",
  "delete-message-owner",
  "delete-reaction-owner",
  "pin-message",
  "query-votes",
  "read-channel",
  "read-channel-members",
  "send-poll",
  "set-message-custom-data",
  "update-message-owner",
  "upload-attachment",
] as const;
/** And outside a chat: making a poll to send in one, and ending your own. */
export const APP_GRANTS = [
  "close-poll-owner",
  "create-poll-any-team",
  "update-poll-owner",
] as const;
export const SETUP_VERSION = 1;
