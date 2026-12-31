import { useState } from "react";

import { useIsOffline } from "@/components/offline-banner";
import { switchAccount, type SavedAccount } from "@/lib/accounts";
import { useAnnounce } from "@/lib/use-announce";

/** Changing account, with why it didn't work. On success the whole app starts again as the other. */
export function useSwitchAccount(): {
  switchTo: (account: SavedAccount) => Promise<void>;
  isSwitching: boolean;
  error: string | null;
} {
  const isOffline = useIsOffline();
  const [isSwitching, setIsSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAnnounce(error);

  async function switchTo(account: SavedAccount) {
    if (isSwitching) return;
    if (isOffline) {
      setError("You're offline. Switch once you're back online.");
      return;
    }
    setError(null);
    setIsSwitching(true);
    try {
      await switchAccount(account);
    } catch {
      setError("Couldn't switch. Check your connection and try again.");
    } finally {
      setIsSwitching(false);
    }
  }

  return { switchTo, isSwitching, error };
}
