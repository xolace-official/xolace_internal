import { useMutation } from "convex/react";
import type { JSX } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";

/**
 * "Mark as live" for an admin, once every task in a feature is verified (Internal testing): a
 * card that asks first (shipping is for good: a shipped feature takes no new work), then marks it
 * Shipped (features.markShipped).
 */
export function ShipSheet({
  featureId,
  title,
  onClose,
}: {
  featureId: Id<"features">;
  title: string;
  onClose: () => void;
}): JSX.Element {
  const markShipped = useMutation(api.features.markShipped);
  const toast = useToast();
  return (
    <ConfirmDialog
      action={{
        key: "ship",
        label: "Mark as live",
        confirm: {
          title: "Mark it as live?",
          message: `${title} moves to Shipped. It takes no new tasks or ideas after that, and this can't be undone.`,
          label: "Mark as live",
        },
        run: async () => {
          await markShipped({ featureId });
          toast("Marked as live");
        },
      }}
      onClose={onClose}
    />
  );
}
