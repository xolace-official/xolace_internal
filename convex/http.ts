import { httpRouter } from "convex/server";

import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";
import { EMAIL_ART } from "./lib/emailArt";
import { OPEN_APP_PAGES, openAppPage } from "./lib/openAppPage";
import { CHAT_TYPE, isFromStream, streamIsOn } from "./lib/stream";
import type { StreamMessage } from "./lib/stream";

const http = httpRouter();

auth.addHttpRoutes(http);

// The buttons in Cadence's emails: pages that open the app. They know nothing about the link (what
// it carries stays in the browser), so there is no caller to check.
for (const [path, page] of Object.entries(OPEN_APP_PAGES)) {
  http.route({
    path,
    method: "GET",
    handler: httpAction(async () => {
      return new Response(openAppPage(page), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          "Referrer-Policy": "no-referrer",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    }),
  });
}

// Stream tells us of each new message, so the others' phones can be told (convex/chats.ts → `heard`).
// Its signature, made with our secret, is the proof.
const MAX_HOOK_BYTES = 1024 * 1024;
http.route({
  path: "/stream",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!streamIsOn()) return new Response("Not found", { status: 404 });
    const sent = await request.arrayBuffer();
    if (sent.byteLength > MAX_HOOK_BYTES) return new Response("Too big", { status: 413 });
    const [first, second] = new Uint8Array(sent);
    const isZipped = first === 0x1f && second === 0x8b;
    const body = isZipped ? await ctx.runAction(internal.streamZip.open, { body: sent }) : sent;
    if (body === null || !(await isFromStream(body, request.headers.get("X-Signature")))) {
      return new Response("Not signed by Stream", { status: 401 });
    }
    const event = JSON.parse(new TextDecoder().decode(body)) as {
      type?: string;
      channel_type?: string;
      channel_id?: string;
      message?: StreamMessage;
    };
    const { message, channel_id: chatId } = event;
    const userId = message?.user?.id;
    if (
      event.type === "message.new" &&
      event.channel_type === CHAT_TYPE &&
      chatId !== undefined &&
      userId !== undefined &&
      (message?.type === "regular" || message?.type === "reply")
    ) {
      // Never its words: they aren't kept here, and no push shows them.
      await ctx.runMutation(internal.chats.heard, { chatId, userId });
    }
    return new Response(null, { status: 200 });
  }),
});

// A head's copy of their team's work (convex/teamCopy.ts). Its long random address is the proof, and
// it's gone after an hour.
http.route({
  pathPrefix: "/copy/",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const id = new URL(request.url).pathname.slice("/copy/".length);
    const copyId = await ctx.runQuery(internal.teamCopy.find, { id });
    const file = copyId === null ? null : await ctx.storage.get(copyId);
    if (file === null) {
      return new Response("This copy is gone. Make a new one in Cadence.", { status: 404 });
    }
    return new Response(file, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }),
});

// The pictures in those emails.
http.route({
  pathPrefix: "/email/",
  method: "GET",
  handler: httpAction(async (_ctx, request) => {
    const name = new URL(request.url).pathname.slice("/email/".length);
    const art = Object.entries(EMAIL_ART).find(([key]) => `${key}.png` === name)?.[1];
    if (art === undefined) return new Response("Not found", { status: 404 });
    return new Response(
      Uint8Array.from(atob(art), (letter) => letter.charCodeAt(0)),
      {
        headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
      }
    );
  }),
});

export default http;
