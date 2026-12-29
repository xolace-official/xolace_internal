import * as Haptics from "expo-haptics";

/** The light tick phones give for a choice: a tab, a menu, a row picked in it. */
export function tick(): void {
  // Some phones have no haptics; that's never worth an error.
  Haptics.selectionAsync().catch(() => undefined);
}
