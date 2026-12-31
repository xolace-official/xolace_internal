import { ConvexReactClient } from "convex/react";

// Written to .env.local by `bunx convex dev`. Only EXPO_PUBLIC_* vars reach the app,
// and they must be read with dot notation so Expo can inline them.
const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL;

if (!convexUrl) {
  throw new Error(
    "EXPO_PUBLIC_CONVEX_URL is not set. Run `bunx convex dev` once to create .env.local (see .env.example)."
  );
}

export const convex = new ConvexReactClient(convexUrl, {
  // The web build would otherwise warn on every reload while a mutation is in flight.
  unsavedChangesWarning: false,
});

const RETRY_MS = [500, 1000, 2000, 4000, 8000, 15000];
const setAuth = convex.setAuth.bind(convex);
let current = 0;

/**
 * Renewing the sign-in must never fail for good. Convex closes its connection, asks for a new token,
 * and opens it again only if that answers: one dropped request there left the app waiting until it was
 * closed. (Convex Auth does try again, but doesn't know the error Expo's `fetch` gives.) So it's asked
 * again until it answers, or another account's takes over. A sign-in that has ended answers null.
 */
convex.setAuth = (fetchToken, onChange, onRefreshChange) => {
  const mine = ++current;
  setAuth(
    async (args) => {
      for (let tries = 0; mine === current; tries++) {
        try {
          return await fetchToken(args);
        } catch {
          const wait = RETRY_MS[Math.min(tries, RETRY_MS.length - 1)];
          await new Promise((resolve) => setTimeout(resolve, wait));
        }
      }
      return null;
    },
    onChange,
    onRefreshChange
  );
};
