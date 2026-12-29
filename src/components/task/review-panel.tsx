import type { JSX, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { REVIEW_LIMITS } from "@convex/lib/constants";
import { longDay, shortDay } from "@convex/lib/dates";
import type { TaskView } from "@convex/lib/views";

import { Field } from "@/components/planning/field";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PillButton, PillRow } from "@/components/ui/pill-button";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { Tick } from "@/components/ui/tick";
import { useSignedInUser } from "@/lib/use-current-user";

import {
  missedCriteria,
  openProof,
  proofParts,
  reviewOutcome,
  useReviewDecision,
  type Review,
} from "./use-review-decision";
import type { TaskReviews } from "./use-task-state";

/**
 * A task's review, as a plain card at the top of the task: the request waiting for a decision,
 * with what was said and the proof link, and the decision right there for whoever makes it (the
 * peer reviewer approves or sends it back; a verifier ticks each check, then verifies or asks for
 * changes). The owner can take it back. With nothing waiting it shows the last outcome that still
 * matters: changes asked for, the code approved, or who verified it. Key it by the pending
 * request's id, so a new one starts clean. Null when there's nothing to show.
 */
export function ReviewPanel({
  task,
  reviews,
  now,
}: {
  task: TaskView;
  reviews: TaskReviews;
  now: number;
}): JSX.Element | null {
  const inkLine = useInkLine();
  const user = useSignedInUser();
  // Next steps are said to the owner ("submit it") or about them ("Kofi submits it"); anything
  // that stops the owner's button (blocked, no verifier) is the note in its place instead.
  const isOwner = task.ownerId === user._id;
  const pending = reviews.pending;
  if (pending !== null) {
    return (
      <PendingCard task={task} reviews={reviews} pending={pending} now={now} isOwner={isOwner} />
    );
  }
  const outcome = reviewOutcome(task, reviews, isOwner);
  if (outcome === null) return null;
  if (outcome.kind === "verified") return <VerifiedCard review={outcome.review} now={now} />;
  if (outcome.kind === "changes") {
    return <ChangesCard task={task} review={outcome.review} now={now} next={outcome.next} />;
  }
  const last = outcome.review;
  return (
    <Card>
      <Eyebrow text="Code approved" />
      <Text style={inkLine}>
        {last.reviewer?.name ?? "The reviewer"} approved the code
        {last.decidedAt !== undefined ? ` on ${shortDay(last.decidedAt, now)}` : ""}. {outcome.next}
      </Text>
      {last.reason ? <Quote text={last.reason} /> : null}
      {last.proofUrl !== undefined ? <ProofLink url={last.proofUrl} /> : null}
    </Card>
  );
}

/** Once verified: who verified it and when, what the owner said, and the proof accepted. */
function VerifiedCard({ review, now }: { review: Review; now: number }): JSX.Element {
  const inkLine = useInkLine();
  return (
    <Card>
      <Eyebrow text="Done" />
      <Text style={inkLine}>
        {review.reviewer !== null ? `Checked by ${review.reviewer.name}` : "Checked"}
        {review.decidedAt !== undefined ? `, ${shortDay(review.decidedAt, now)}` : ""}
        {review.submitter !== null ? `. Finished by ${review.submitter.name}` : ""}
      </Text>
      {review.note !== "" ? <Quote text={review.note} /> : null}
      {review.proofUrl !== undefined ? <ProofLink url={review.proofUrl} /> : null}
      {review.reason ? (
        <Text style={inkLine}>
          <Text style={{ fontFamily: fonts.bold }}>Their note: </Text>
          {review.reason}
        </Text>
      ) : null}
    </Card>
  );
}

function useInkLine() {
  return {
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 21,
    color: usePageColors().text,
  } as const;
}

function Card({ children }: { children: ReactNode }): JSX.Element {
  const c = usePageColors();
  return (
    <View
      style={{
        gap: 12,
        borderRadius: 20,
        borderCurve: "continuous",
        backgroundColor: c.panel,
        padding: 18,
      }}
    >
      {children}
    </View>
  );
}

function Eyebrow({ text }: { text: string }): JSX.Element {
  const c = usePageColors();
  return <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.muted }}>{text}</Text>;
}

function Quote({ text }: { text: string }): JSX.Element {
  const inkLine = useInkLine();
  return (
    <Text
      selectable
      style={{ ...inkLine, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 }}
    >
      “{text}”
    </Text>
  );
}

/**
 * The proof link: opens it in the browser. The server only stores plain http(s) links
 * (cleanProofUrl); anything else (a row edited by hand) isn't opened.
 */
export function ProofLink({ url }: { url: string }): JSX.Element {
  const c = usePageColors();
  // The site in full and bold first, then the rest (proofParts).
  const { host, rest } = proofParts(url);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open the link: ${url}`}
      onPress={() => openProof(url)}
      className="active:opacity-60"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        alignSelf: "flex-start",
        maxWidth: "100%",
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 7,
        backgroundColor: c.page,
        borderWidth: 1,
        borderColor: c.hairline,
      }}
    >
      <Sym symbol={symbols.arrowUpRight} size={13} color={c.text} weight="semibold" />
      <Text
        numberOfLines={3}
        style={{ flexShrink: 1, fontFamily: fonts.medium, fontSize: 13, color: c.text }}
      >
        <Text style={{ fontFamily: fonts.extraBold }}>{host}</Text>
        {rest}
      </Text>
    </Pressable>
  );
}

/** The changes asked for (by the peer reviewer or a verifier), until the owner sends it again. */
function ChangesCard({
  task,
  review,
  now,
  next,
}: {
  task: TaskView;
  review: Review;
  now: number;
  /** What happens next, from the server's flags and said to (or about) the owner. */
  next: string;
}): JSX.Element {
  const inkLine = useInkLine();
  // The criteria as they were when ticked (the plan can change once it's sent back).
  const missed = missedCriteria(task, review);
  const who = review.reviewer?.name ?? "The reviewer";
  return (
    <Card>
      <Eyebrow
        text={review.stage === "peer_review" ? "Sent back from review" : "Changes asked for"}
      />
      <Text style={inkLine}>
        {who}
        {review.decidedAt !== undefined ? `, ${shortDay(review.decidedAt, now)}` : ""}. {next}
      </Text>
      {review.reason ? <Quote text={review.reason} /> : null}
      {missed.length > 0 ? (
        <View style={{ gap: 4 }}>
          <Text style={{ ...inkLine, fontFamily: fonts.bold }}>Not done yet:</Text>
          {missed.map((criterion, i) => (
            <Text key={i} style={inkLine}>
              • {criterion}
            </Text>
          ))}
        </View>
      ) : null}
      {review.proofUrl !== undefined ? <ProofLink url={review.proofUrl} /> : null}
    </Card>
  );
}

/** The request waiting for a decision, with the decision for whoever makes it. */
function PendingCard({
  task,
  reviews,
  pending,
  now,
  isOwner,
}: {
  task: TaskView;
  reviews: TaskReviews;
  pending: Review;
  now: number;
  /** The signed-in user owns the task. */
  isOwner: boolean;
}): JSX.Element {
  const inkLine = useInkLine();
  const c = usePageColors();
  const decision = useReviewDecision({ task, reviews, pending, isOwner });
  const {
    peer,
    who,
    reviewerName,
    canDecide,
    title,
    waitingLine,
    mode,
    setMode,
    confirmingTakeBack,
    setConfirmingTakeBack,
    note,
    setNote,
    ticks,
    allTicked,
    busy,
    error,
  } = decision;

  const errorLine =
    error !== null ? (
      <Text
        accessibilityRole="alert"
        style={{ ...inkLine, fontFamily: fonts.bold, color: c.danger }}
      >
        {error}
      </Text>
    ) : null;

  return (
    <Card>
      <View
        accessible
        accessibilityLabel={`${peer ? "Code review asked for" : "Finished, to be checked"} by ${who}, ${longDay(pending._creationTime)}.${pending.note ? ` ${pending.note}` : ""}`}
        style={{ gap: 6 }}
      >
        <Eyebrow text={peer ? "Code review" : "Ready to check"} />
        <Text
          style={{
            fontFamily: fonts.bold,
            fontSize: 20,
            lineHeight: 26,
            color: c.text,
          }}
        >
          {title}
        </Text>
        <Text style={inkLine}>
          {who} {peer ? "asked" : "finished it"}, {shortDay(pending._creationTime, now)}
        </Text>
        {pending.note !== "" ? <Quote text={pending.note} /> : null}
      </View>
      {pending.proofUrl !== undefined ? <ProofLink url={pending.proofUrl} /> : null}

      {!peer && canDecide ? (
        <View style={{ gap: 8 }}>
          <Text style={{ ...inkLine, fontFamily: fonts.bold }}>Tick what&apos;s done</Text>
          <CriteriaTicks
            criteria={task.acceptanceCriteria}
            ticks={ticks}
            onToggle={decision.toggleTick}
          />
        </View>
      ) : null}

      {!canDecide ? (
        <View style={{ gap: 10 }}>
          <Text style={{ ...inkLine, fontFamily: fonts.semibold }}>{waitingLine}</Text>
          {errorLine}
          {reviews.canWithdraw ? (
            <>
              <PillButton
                label="Take it back"
                variant="secondary"
                onPress={() => setConfirmingTakeBack(true)}
              />
              {confirmingTakeBack ? (
                <ConfirmDialog
                  action={{
                    key: "take-back",
                    label: "Take it back",
                    confirm: {
                      title: "Take it back?",
                      message: `It goes back to In progress, and ${
                        peer ? (reviewerName ?? "the reviewer") : "whoever checks it"
                      } no longer sees it.`,
                      label: "Take it back",
                    },
                    run: async () => decision.takeBack(),
                  }}
                  onClose={() => setConfirmingTakeBack(false)}
                />
              ) : null}
            </>
          ) : null}
        </View>
      ) : mode === null ? (
        <View style={{ gap: 10 }}>
          {errorLine}
          {!peer && !allTicked ? (
            <Text style={{ ...inkLine, fontSize: 14, color: c.muted }}>
              Tick everything that&apos;s done to approve it.
            </Text>
          ) : null}
          <PillButton
            label="Approve"
            isDisabled={!peer && !allTicked}
            onPress={() => setMode("approve")}
          />
          <PillButton
            label="Ask for changes"
            variant="secondary"
            onPress={() => setMode("changes")}
          />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: fonts.extraBold, fontSize: 16, color: c.text }}>
            {mode === "approve"
              ? peer
                ? "Approve the code?"
                : "Approve it?"
              : `Tell ${who} what needs changing`}
          </Text>
          {mode === "changes" && !peer ? (
            <Text style={{ ...inkLine, fontSize: 13 }}>
              Tick what is done above, so {who} sees what&apos;s left.
            </Text>
          ) : null}
          {errorLine}
          <Field
            label={mode === "approve" ? "Note (optional)" : "What needs changing"}
            value={note}
            onChangeText={setNote}
            placeholder={
              mode === "approve"
                ? "Anything to add"
                : peer
                  ? "e.g. The right code is rejected too"
                  : "e.g. The second one isn't done yet"
            }
            multiline
            maxLength={REVIEW_LIMITS.note}
            autoFocus={mode === "changes"}
          />
          <PillRow>
            <PillButton
              label="Cancel"
              variant="secondary"
              isDisabled={busy}
              onPress={decision.cancel}
            />
            <PillButton
              label={mode === "approve" ? "Approve" : "Ask for changes"}
              isLoading={busy}
              onPress={() => decision.send(mode === "approve")}
            />
          </PillRow>
        </View>
      )}
    </Card>
  );
}

/** Each thing that has to be true, to tick once you've checked it. */
export function CriteriaTicks({
  criteria,
  ticks,
  onToggle,
}: {
  criteria: readonly string[];
  ticks: readonly boolean[];
  onToggle: (index: number) => void;
}): JSX.Element {
  const inkLine = useInkLine();
  return (
    <View>
      {criteria.map((criterion, i) => {
        const on = ticks[i];
        return (
          <Pressable
            key={`${i}-${criterion}`}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={criterion}
            onPress={() => onToggle(i)}
            className="active:opacity-70"
            style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 14 }}
          >
            <Tick isOn={on} />
            <Text style={{ ...inkLine, flex: 1, fontSize: 15, lineHeight: 22 }}>{criterion}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
