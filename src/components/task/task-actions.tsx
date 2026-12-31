import { useMutation } from "convex/react";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { useIsOffline } from "@/components/offline-banner";
import { Field } from "@/components/planning/field";
import { LinkButton, PillButton, PillRow } from "@/components/ui/pill-button";
import { fonts, usePageColors } from "@/components/ui/theme";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useAnnounce } from "@/lib/use-announce";
import { useToast } from "@/components/ui/toast";

/**
 * The owner's buttons, pinned under the task while it's in their hands: one main one, then the
 * rest as quiet words. Posting an update is the main one until the work is ready for its next
 * step (`review`: ask for a peer review, or submit it for verification).
 */
export function OwnerActions({
  canExtend,
  onUpdate,
  onExtend,
  review,
}: {
  canExtend: boolean;
  onUpdate: () => void;
  onExtend: () => void;
  review: { label: string; isMain: boolean; onPress: () => void } | null;
}): JSX.Element {
  const update = { label: "Update", onPress: onUpdate };
  const main = review?.isMain === true ? review : update;
  const rest = [
    review?.isMain === true ? update : review,
    canExtend ? { label: "Ask for more time", onPress: onExtend } : null,
  ].filter((action) => action !== null);
  return (
    <View style={{ gap: 4 }}>
      <PillButton label={main.label} onPress={main.onPress} />
      {rest.length > 0 ? (
        <PillRow>
          {rest.map((action) => (
            <LinkButton key={action.label} label={action.label} onPress={action.onPress} />
          ))}
        </PillRow>
      ) : null}
    </View>
  );
}

/** An admin's answer to a proposal: approve it (opens the plan) or decline it, with a reason. */
export function ProposalActions({
  taskId,
  onApprove,
}: {
  taskId: Id<"tasks">;
  onApprove: () => void;
}): JSX.Element {
  const declineProposal = useMutation(api.tasks.declineProposal);
  const toast = useToast();
  const [isDeclining, setIsDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  useAnnounce(error);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const c = usePageColors();
  const isOffline = useIsOffline();

  async function decline() {
    if (reason.trim() === "") {
      setError("Give a reason so the proposer knows why.");
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await declineProposal({ taskId, reason });
      toast("Idea declined");
      setIsDeclining(false);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isDeclining) {
    return (
      <PillRow>
        <PillButton label="Decline" variant="secondary" onPress={() => setIsDeclining(true)} />
        <PillButton label="Approve" onPress={onApprove} />
      </PillRow>
    );
  }

  return (
    <View
      style={{
        gap: 14,
        borderRadius: 26,
        backgroundColor: c.panel,
        borderWidth: 1,
        borderColor: c.hairline,
        padding: 18,
      }}
    >
      <Text style={{ fontFamily: fonts.extraBold, fontSize: 17, color: c.text }}>
        Why are you declining it?
      </Text>
      {error !== null ? (
        <Text
          accessibilityRole="alert"
          style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.danger }}
        >
          {error}
        </Text>
      ) : null}
      <Field
        label="Your reason"
        value={reason}
        onChangeText={setReason}
        placeholder="e.g. Out of scope for v1"
        multiline
        autoFocus
      />
      <PillRow>
        <PillButton label="Cancel" variant="secondary" onPress={() => setIsDeclining(false)} />
        <PillButton label="Decline" onPress={decline} isLoading={isSubmitting} />
      </PillRow>
    </View>
  );
}
