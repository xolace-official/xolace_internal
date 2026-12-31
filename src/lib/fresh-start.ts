import { useEffect, useSyncExternalStore } from "react";
import { AppState, Linking } from "react-native";

/**
 * Starting afresh: the first time Cadence comes back on a new day it opens as if it had been
 * closed (the opening, the Board, everything loaded again), instead of where you left it yesterday.
 * The root layout builds the whole app again each time `useRun` changes.
 */
let run = 0;
let day = today();
/** Forms with something typed in them: they're never thrown away for a new day. */
let unsaved = 0;
/** When a link or a tapped push last opened a page: it goes there, not to the Board. */
let sentSomewhereAt = 0;
const listeners = new Set<() => void>();

const SETTLE_MS = 150;
const JUST_NOW_MS = 3000;

/** The day on the phone's own clock, since it's your morning that counts. */
function today(): string {
  return new Date().toDateString();
}

/** Counts the times the app started afresh since it was opened. */
export function useRun(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => run
  );
}

/** A form with changes calls this, and what it returns once they're saved or thrown away. */
export function keepOpen(): () => void {
  unsaved += 1;
  return () => {
    unsaved -= 1;
  };
}

/** Whether something typed isn't saved yet. */
export const hasUnsaved = (): boolean => unsaved > 0;

/** A tapped push is opening its page. */
export function goingSomewhere(): void {
  sentSomewhereAt = Date.now();
}

function startNewDay(): void {
  if (day === today() || unsaved > 0) return;
  day = today();
  if (Date.now() - sentSomewhereAt < JUST_NOW_MS) return;
  run += 1;
  listeners.forEach((listener) => listener());
}

/** Watches for the first open of each day. Once, in the root layout. */
export function useFreshStartEachDay(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const link = Linking.addEventListener("url", goingSomewhere);
    const state = AppState.addEventListener("change", (next) => {
      clearTimeout(timer);
      // A moment first, so a link or push that opened the app is heard before this decides.
      if (next === "active") timer = setTimeout(startNewDay, SETTLE_MS);
    });
    return () => {
      clearTimeout(timer);
      link.remove();
      state.remove();
    };
  }, []);
}
