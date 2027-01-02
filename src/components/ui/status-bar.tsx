import { isRunningInExpoGo } from "expo";
import { StatusBar as PhoneStatusBar } from "expo-status-bar";
import { useEffect, useId, useSyncExternalStore, type JSX } from "react";
import { Platform } from "react-native";

/**
 * The colour of the time, signal and battery at the top of the phone: "dark" on a light page,
 * "light" on a dark or blue one.
 *
 * An installed iPhone app asks the page on the screen for it, and never looks at what
 * expo-status-bar says (Expo Go does, so it looks right there either way). So the style is kept here
 * too, and the root layout hands it to its pages (`useScreenStatusBar`). Always use this one,
 * never expo-status-bar itself.
 */
type Style = "light" | "dark";

/** What each page on the screen asks for. The last one to come wins, as in expo-status-bar. */
const wanted = new Map<string, Style>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const current = (): Style | undefined => [...wanted.values()].at(-1);

export function StatusBar({ style }: { style: Style }): JSX.Element {
  const id = useId();
  useEffect(() => {
    wanted.set(id, style); // A change keeps its place in the order.
    tell();
  }, [id, style]);
  useEffect(
    () => () => {
      wanted.delete(id);
      tell();
    },
    [id]
  );
  return <PhoneStatusBar style={style} />;
}

/**
 * For the root layout's Stack only: the pages inside it set none of their own, so the iPhone takes
 * this one for all of them, the forms that slide up included. Not in Expo Go, which refuses it, nor
 * on Android, where expo-status-bar is enough.
 */
export function useScreenStatusBar(otherwise: Style): { statusBarStyle?: Style } {
  const style = useSyncExternalStore(subscribe, current) ?? otherwise;
  return Platform.OS === "ios" && !isRunningInExpoGo() ? { statusBarStyle: style } : {};
}
