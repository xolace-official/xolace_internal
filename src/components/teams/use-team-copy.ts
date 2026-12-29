import { useAction } from "convex/react";
import { useState } from "react";
import { Linking } from "react-native";

import { api } from "@convex/_generated/api";

import { useIsOffline } from "@/components/offline-banner";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";

/** The head's copy of everything the team wrote: made on the server, opened in the browser. */
export function useTeamCopy(): {
  open: () => Promise<void>;
  isBusy: boolean;
  error: string | null;
} {
  const make = useAction(api.teamCopy.make);
  const isOffline = useIsOffline();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    if (isBusy) return;
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      await Linking.openURL(await make({}));
    } catch (e) {
      setError(getErrorMessage(e, "The copy couldn't be made. Try again."));
    } finally {
      setIsBusy(false);
    }
  }
  return { open, isBusy, error };
}
