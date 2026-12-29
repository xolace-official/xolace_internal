import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";
import { Uniwind } from "uniwind";

/**
 * Cadence's theme: black or off-white. "System" follows the phone (until someone chooses, that's
 * what it does); Light or Dark is kept on this device (expo-secure-store) and wins over the
 * phone's setting. Uniwind applies it everywhere: HeroUI, the bespoke screens (usePageColors) and
 * the system's own controls.
 */

const KEY = "cadence.theme";
export type ThemeChoice = "system" | "light" | "dark";

let chosen: ThemeChoice = "system";
const listeners = new Set<() => void>();

function apply(choice: ThemeChoice): void {
  chosen = choice;
  Uniwind.setTheme(choice);
  listeners.forEach((listener) => listener());
}

/** At start-up, before the first screen: re-apply the theme chosen on this device, if any. */
export async function applySavedTheme(): Promise<void> {
  try {
    const stored = await SecureStore.getItemAsync(KEY);
    if (stored === "light" || stored === "dark") apply(stored);
  } catch {
    // Storage unavailable: follow the phone.
  }
}

/** Settings → Theme: apply now, and remember it on this device. */
export function chooseTheme(choice: ThemeChoice): void {
  apply(choice);
  SecureStore.setItemAsync(KEY, choice).catch(() => {
    // Storage unavailable: the choice lasts until the app closes.
  });
}

/** What was chosen on this device (not the colours it comes out as: that's usePageColors). */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => chosen
  );
}
