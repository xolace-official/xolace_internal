import type { JSX } from "react";

import { ActionSheet } from "@/components/ui/action-sheet";
import { symbols } from "@/components/ui/sym";

export type ChatAddition = "library" | "camera" | "task";

const CHOICES = [
  { key: "library", label: "Photo", symbol: symbols.photo },
  { key: "camera", label: "Take a photo", symbol: symbols.camera },
  { key: "task", label: "Show a task", symbol: symbols.tabTasks },
] as const;

/** What the + in a chat adds. `onChoose` is called as it starts to close: act in `onClose`. */
export function AddCard({
  onChoose,
  onClose,
}: {
  onChoose: (what: ChatAddition) => void;
  onClose: () => void;
}): JSX.Element {
  return (
    <ActionSheet
      title="Add to the chat"
      actions={CHOICES.map((choice) => ({
        ...choice,
        local: true,
        run: async () => onChoose(choice.key),
      }))}
      onClose={onClose}
    />
  );
}
