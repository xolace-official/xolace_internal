import { defineApp } from "convex/server";
import { v } from "convex/values";

/**
 * The app's deployment settings. Environment variables declared here are typed on `env`
 * (import from "./_generated/server").
 */
const app = defineApp({
  env: {
    // "on" only on a dev deployment: lets demo:seed and demo:clear run (convex/demo.ts).
    //   bunx convex env set CADENCE_DEMO on
    CADENCE_DEMO: v.optional(v.string()),
    // Invites by email (convex/emails.ts): Resend's key, and the address they come from. Without
    // both, admins share the code themselves.
    RESEND_API_KEY: v.optional(v.string()),
    RESEND_FROM_EMAIL: v.optional(v.string()),
    // Chat, through Stream (getstream.io): the app's key, and the secret that signs people in to it.
    // The secret never leaves the server.
    STREAM_API_KEY: v.optional(v.string()),
    STREAM_API_SECRET: v.optional(v.string()),
  },
});

export default app;
