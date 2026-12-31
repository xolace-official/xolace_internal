import { useEffect, useState, useSyncExternalStore, type JSX } from "react";
import { Text, View } from "react-native";

import { useIsOffline } from "@/components/offline-banner";
import { Spinner } from "@/components/ui/spinner";
import { fonts, usePageColors } from "@/components/ui/theme";

// How many are on screen, so the opening (opening.tsx) knows whether there's still something to wait for.
let shown = 0;
const listeners = new Set<() => void>();
function count(by: 1 | -1): void {
  shown += by;
  listeners.forEach((listener) => listener());
}

/** Whether the app is still behind a full-screen spinner. */
export function useIsLoadingScreen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => shown > 0
  );
}

/** Loading for longer than this, it says so. */
export const SLOW_MS = 12_000;

/**
 * A full-screen spinner while the app (or the signed-in area) loads. Offline it says why it's
 * waiting, since nothing can load until the connection is back; on a slow one, that it's still trying.
 */
export function LoadingScreen(): JSX.Element {
  const isOffline = useIsOffline();
  const c = usePageColors();
  useEffect(() => {
    count(1);
    return () => count(-1);
  }, []);
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-background px-8">
      <Spinner />
      {isOffline || isSlow ? (
        <Text
          accessibilityRole="alert"
          style={{ textAlign: "center", fontFamily: fonts.medium, fontSize: 15, color: c.muted }}
        >
          {isOffline
            ? "Waiting for a connection. Cadence needs the internet to load."
            : "This is taking longer than usual. Cadence is still trying."}
        </Text>
      ) : null}
    </View>
  );
}
