import * as SecureStore from "expo-secure-store";

/** Where Convex Auth keeps its tokens: the Keychain (iOS) or Keystore (Android). */
export const authStorage = {
  getItem: SecureStore.getItemAsync,
  setItem: SecureStore.setItemAsync,
  removeItem: SecureStore.deleteItemAsync,
};
