import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

/*
 Settings → Accessibility → Reduce Transparency (iOS): when it's on, overlays use a plain dim instead of a blur. Read once, then kept current by
 the system's change events; shared by every overlay.
*/

let reduce = false;
let started = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === reduce) return;
  reduce = next;
  for (const listener of listeners) listener();
}

function start() {
  if (started) return;
  started = true;
  AccessibilityInfo.isReduceTransparencyEnabled()
    .then(set)
    .catch(() => {});
  AccessibilityInfo.addEventListener("reduceTransparencyChanged", set);
}

export function useReduceTransparency(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      start();
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    () => reduce,
    () => false
  );
}
