import { useConvex } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useIsOffline } from "@/components/offline-banner";
import { useToast } from "@/components/ui/toast";

import { tick } from "./haptics";

/** Long enough to be seen; and how long to wait for a connection before saying so. */
const SHOW_MS = 700;
const GIVE_UP_MS = 8000;

/**
 * Pull to refresh. Pages already change by themselves the moment something changes on the server,
 * so a pull makes sure the phone is connected and nothing is still on its way, and says so when it
 * can't.
 */
export function useRefresh(): { isRefreshing: boolean; refresh: () => void } {
  const convex = useConvex();
  const toast = useToast();
  const isOffline = useIsOffline();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const refresh = useCallback(() => {
    tick();
    setIsRefreshing(true);
    const started = Date.now();
    const check = () => {
      if (!isMounted.current) return;
      const waited = Date.now() - started;
      const { isWebSocketConnected, hasInflightRequests } = convex.connectionState();
      const isDone = isWebSocketConnected && !hasInflightRequests && !isOffline;
      if (waited >= SHOW_MS && (isDone || isOffline || waited >= GIVE_UP_MS)) {
        setIsRefreshing(false);
        if (!isDone) toast("Couldn't refresh. Check your connection.", "problem");
        return;
      }
      setTimeout(check, 100);
    };
    check();
  }, [convex, isOffline, toast]);

  return { isRefreshing, refresh };
}
