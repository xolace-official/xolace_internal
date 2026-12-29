import { useState } from "react";

import { useIsOffline } from "@/components/offline-banner";
import type { SymbolSpec } from "@/components/ui/sym";
import { getErrorMessage } from "@/lib/errors";

export type SheetAction = {
  key: string;
  label: string;
  symbol?: SymbolSpec;
  /** A line under the label: what the action does. */
  description?: string;
  destructive?: boolean;
  /** Asks first, in a pop-up (ConfirmDialog): a question, what will happen, and the button's label. */
  confirm?: { title: string; message: string; label: string };
  /** The work. Errors it throws are shown in the sheet, which then stays open. */
  run: () => Promise<void>;
  /** Back to the options afterwards instead of closing (e.g. New code, to share the new one). */
  stayOpen?: boolean;
  /** Needs no server (Share, Copy), so it works offline too. */
  local?: boolean;
};

/** What a save tapped offline says: Convex would hold it, spinning, until the connection's back. */
export const OFFLINE_SAVE_MESSAGE = "You're offline. Try again once you reconnect.";

/**
 * The state behind a sheet of actions and an "are you sure?": whether an action is running, and the
 * error from the last one. Offline, an action that needs the server says so instead of running (Convex holds it until reconnect, so it would
 * spin with the sheet locked); one already running doesn't lock the sheet any more.
 */
export function useSheetActions(onClose: () => void): {
  busy: boolean;
  /** Busy, and online: no swiping it away (offline it can always close). */
  locked: boolean;
  error: string | null;
  /** Run an action. */
  run: (action: SheetAction) => Promise<void>;
  /** Close the sheet (not while an action is running, unless offline). */
  close: () => void;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOffline = useIsOffline();

  async function run(action: SheetAction) {
    if (isOffline && action.local !== true) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await action.run();
      setBusy(false);
      if (action.stayOpen !== true) onClose();
    } catch (e) {
      setError(getErrorMessage(e));
      setBusy(false);
    }
  }

  return {
    busy,
    locked: busy && !isOffline,
    error,
    run,
    close: () => {
      if (busy && !isOffline) return;
      setError(null);
      onClose();
    },
  };
}
