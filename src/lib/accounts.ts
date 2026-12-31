import { ConvexHttpClient } from "convex/browser";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

import { api } from "@convex/_generated/api";

import { clearTokens, readRefreshToken, saveTokens } from "./auth-storage";
import { convex } from "./convex";
import type { CurrentUser } from "./use-current-user";

/**
 * The accounts signed in on this phone, e.g. the one that runs Cadence and the one on a team. Each
 * keeps its own tokens under its own name (its `slot`), and the root layout gives Convex Auth the
 * open one's, so changing account never signs anyone out. The list itself holds no secrets: only
 * what the switch button shows.
 */
export type SavedAccount = {
  slot: string;
  userId: string;
  name: string;
  email: string;
  /** Their team's name; null for whoever runs Cadence. */
  team: string | null;
  picture: string | null;
};

type State = {
  /** Whose tokens the app is using. */
  slot: string;
  /** Everyone signed in here, the last used first. */
  accounts: readonly SavedAccount[];
  /** The account to sign in to again, when its sign-in had ended. */
  again: string | null;
};

export const MAX_ACCOUNTS = 5;

/** The first account's: the name Convex Auth used before there could be more than one. */
const FIRST_SLOT = "";
const KEY = `cadence.accounts.${convex.url.replace(/[^a-zA-Z0-9]/g, "")}`;

let state: State = load();
const listeners = new Set<() => void>();

function load(): State {
  try {
    const saved = JSON.parse(SecureStore.getItem(KEY) ?? "null") as Pick<
      State,
      "slot" | "accounts"
    > | null;
    if (saved !== null) return { slot: saved.slot, accounts: saved.accounts, again: null };
  } catch {
    // Storage unavailable, or not ours to read: just the one account.
  }
  return { slot: FIRST_SLOT, accounts: [], again: null };
}

function set(next: Partial<State>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

/** Remembers the list, and which account opens next time. Not a new one until it's signed in. */
function save(): void {
  const { slot, accounts } = state;
  SecureStore.setItemAsync(KEY, JSON.stringify({ slot, accounts })).catch(() => {
    // Storage unavailable: the list lasts until the app closes.
  });
}

function useAccounts(): State {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state
  );
}

/** Which tokens Convex Auth uses. A new value starts the signed-in part of the app afresh. */
export const useAccountSlot = (): string => useAccounts().slot;
export const namespaceOf = (slot: string): string => convex.url + slot;

/** The other accounts signed in on this phone, the last used first. */
export function useOtherAccounts(): SavedAccount[] {
  const { slot, accounts } = useAccounts();
  return accounts.filter((account) => account.slot !== slot);
}

/** The email of an account whose sign-in had ended, to sign in to again. */
export const useSignInAgain = (): string | null => useAccounts().again;

/** Keeps the open account's row up to date. Signing in to one that's here already replaces it. */
export function rememberAccount(user: CurrentUser): void {
  const { slot, accounts } = state;
  const mine: SavedAccount = {
    slot,
    userId: user._id,
    name: user.name,
    email: user.email,
    team: user.team?.name ?? null,
    picture: user.picture,
  };
  if (state.again === null && JSON.stringify(accounts[0]) === JSON.stringify(mine)) return;
  for (const old of accounts) {
    if (old.userId === mine.userId && old.slot !== slot) void endSession(old.slot);
  }
  const others = accounts.filter((old) => old.slot !== slot && old.userId !== mine.userId);
  set({ accounts: [mine, ...others], again: null });
  save();
}

/** Takes an account off the list. */
export function forgetAccount(slot: string): void {
  if (!state.accounts.some((account) => account.slot === slot)) return;
  set({ accounts: state.accounts.filter((account) => account.slot !== slot) });
  save();
}

const newSlot = (): string => `a${Date.now().toString(36)}`;

/** Opens the welcome page to sign in to another account. The open one stays signed in. */
export function addAccount(): void {
  set({ slot: newSlot(), again: null });
}

/**
 * Opens another account, once the server has said it's still signed in. If it isn't (logged out,
 * switched off, or left too long), it goes to that account's password instead. Throws if the server
 * can't be reached: nothing changes then.
 */
export async function switchAccount(account: SavedAccount): Promise<void> {
  if ((await renew(account.slot)) === null) {
    forgetAccount(account.slot);
    set({ slot: newSlot(), again: account.email });
    return;
  }
  open(account.slot);
}

/** Another account that's still signed in, to go to when logging out of this one; or null. */
export async function findNextAccount(): Promise<SavedAccount | null> {
  for (const account of state.accounts.filter(({ slot }) => slot !== state.slot)) {
    if ((await renew(account.slot)) !== null) return account;
    forgetAccount(account.slot);
  }
  return null;
}

/** Logs out of the open account and goes to `next`. */
export function leaveFor(next: SavedAccount): void {
  const left = state.slot;
  open(next.slot);
  forgetAccount(left);
  void endSession(left);
}

function open(slot: string): void {
  set({ slot, again: null });
  save();
}

/** Asks the server for new tokens for an account that isn't open; null once it's signed out. */
async function renew(slot: string): Promise<string | null> {
  const namespace = namespaceOf(slot);
  const refreshToken = await readRefreshToken(namespace);
  if (refreshToken === null) return null;
  const { tokens } = await new ConvexHttpClient(convex.url).action(api.auth.signIn, {
    refreshToken,
  });
  if (!tokens) {
    await clearTokens(namespace);
    return null;
  }
  await saveTokens(namespace, tokens);
  return tokens.token;
}

/** Signs an account that isn't open out, here and on the server. */
async function endSession(slot: string): Promise<void> {
  try {
    const token = await renew(slot);
    if (token !== null) {
      const client = new ConvexHttpClient(convex.url);
      client.setAuth(token);
      await client.action(api.auth.signOut, {});
    }
  } catch {
    // Unreachable: its tokens still go from this phone, and the session runs out by itself.
  } finally {
    await clearTokens(namespaceOf(slot)).catch(() => undefined);
  }
}
