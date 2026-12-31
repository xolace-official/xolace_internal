"use node";

import { gunzipSync } from "node:zlib";

import { v } from "convex/values";

import { internalAction } from "./_generated/server";

const MAX_BYTES = 1024 * 1024;

/** Stream may zip what it sends to /stream (convex/http.ts), and only Node can open that here. */
export const open = internalAction({
  args: { body: v.bytes() },
  returns: v.union(v.null(), v.bytes()),
  handler: async (_ctx, { body }) => {
    try {
      const opened = gunzipSync(new Uint8Array(body), { maxOutputLength: MAX_BYTES });
      return new Uint8Array(opened).buffer;
    } catch {
      return null; // not a zip, or far too big: not Stream's
    }
  },
});
