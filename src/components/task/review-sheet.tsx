import { useMutation } from "convex/react";
import { useState, type JSX } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { REVIEW_LIMITS } from "@convex/lib/constants";

import { Field } from "@/components/planning/field";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SheetScrollView } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

/** A proof link as typed: empty, or something that looks like a web address. */
function linkProblem(link: string): string | null {
  const url = link.trim();
  if (url === "") return null;
  return /^https?:\/\/\S+$/i.test(url) ? null : "The link must start with https:// (or http://).";
}

/**
 * The owner's request, in a card over the page: ask the peer reviewer to review a code task
 * (`peer`: a note and a link, both optional), or submit a task for verification (`submit`: a note,
 * needed, and a link as proof, optional: a PR, a build, a page). Links only for now. Submitting
 * sets progress to 100% (reviews.submit), and the card says so.
 */
export function ReviewSheet({
  mode,
  taskId,
  reviewerName,
  verifierWords,
  onClose,
}: {
  mode: "peer" | "submit";
  taskId: Id<"tasks">;
  /** The peer reviewer's name (asking for a peer review). */
  reviewerName?: string;
  /** Who verifies it, in words (submitting): "An admin checks it." */
  verifierWords?: string;
  onClose: () => void;
}): JSX.Element {
  const requestPeerReview = useMutation(api.reviews.requestPeerReview);
  const submit = useMutation(api.reviews.submit);
  const toast = useToast();
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const peer = mode === "peer";
  const problem =
    linkProblem(link) ??
    (!peer && note.trim() === "" ? "Say what's done, for whoever checks it." : null);

  return (
    <SaveSheet
      title={peer ? "Ask for a code review" : "Send it to be checked"}
      note={
        peer
          ? `${reviewerName ?? "The reviewer"} reviews the code, then approves it or asks for changes.`
          : `${verifierWords ?? "An admin checks it."} They tick off each thing it needs, then it's done.`
      }
      // Always sendable once it's valid (a peer review needs nothing typed).
      isChanged
      problem={problem}
      saveLabel={peer ? "Ask for review" : "Send"}
      onSave={async () => {
        if (peer) {
          await requestPeerReview({ taskId, note, proofUrl: link });
          toast("Sent for a code review");
        } else {
          await submit({ taskId, note, proofUrl: link });
          toast("Sent to be checked");
        }
      }}
      onClose={onClose}
    >
      <SheetScrollView
        contentContainerStyle={{ gap: 18, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}
      >
        <Field
          label={peer ? "What to look at (optional)" : "What's done"}
          value={note}
          onChangeText={setNote}
          placeholder={
            peer
              ? "e.g. The error paths in the invite check"
              : "e.g. Both cases work and are tested"
          }
          multiline
          maxLength={REVIEW_LIMITS.note}
        />
        <Field
          label={peer ? "Link (optional)" : "Proof (optional)"}
          value={link}
          onChangeText={setLink}
          placeholder="https://… a PR, a build or a page"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={REVIEW_LIMITS.url}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
