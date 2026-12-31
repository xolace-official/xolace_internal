import * as SecureStore from "expo-secure-store";

/** Where Convex Auth keeps its tokens: the Keychain (iOS) or Keystore (Android). */
export const authStorage = {
  getItem: SecureStore.getItemAsync,
  setItem: SecureStore.setItemAsync,
  removeItem: SecureStore.deleteItemAsync,
};

export type Tokens = { token: string; refreshToken: string };

/**
 * The names Convex Auth (0.0.101, react/client.tsx) gives a sign-in's two tokens, so the accounts
 * that aren't open can be checked and ended (lib/accounts.ts). Check them after any upgrade.
 */
const keysOf = (namespace: string) => {
  const suffix = namespace.replace(/[^a-zA-Z0-9]/g, "");
  return {
    token: `__convexAuthJWT_${suffix}`,
    refreshToken: `__convexAuthRefreshToken_${suffix}`,
  };
};

export async function readRefreshToken(namespace: string): Promise<string | null> {
  return await SecureStore.getItemAsync(keysOf(namespace).refreshToken);
}

export async function saveTokens(namespace: string, tokens: Tokens): Promise<void> {
  const keys = keysOf(namespace);
  // The refresh token first: the one before it has just been used up.
  await SecureStore.setItemAsync(keys.refreshToken, tokens.refreshToken);
  await SecureStore.setItemAsync(keys.token, tokens.token);
}

export async function clearTokens(namespace: string): Promise<void> {
  const keys = keysOf(namespace);
  await SecureStore.deleteItemAsync(keys.token);
  await SecureStore.deleteItemAsync(keys.refreshToken);
}
