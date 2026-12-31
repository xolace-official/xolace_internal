import { useMutation } from "convex/react";
import { useEffect, useState, type JSX, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";
import { REVIEW_LIMITS } from "@convex/lib/constants";
import { shortDay } from "@convex/lib/dates";

import { firstName } from "@/components/board/task-lines";
import { useIsOffline } from "@/components/offline-banner";
import { Avatar } from "@/components/people/avatar";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { LinkButton, PillButton } from "@/components/ui/pill-button";
import { LongText } from "@/components/ui/section";
import { Sheet, SheetScrollView, useSheet } from "@/components/ui/sheet";
import { ListSkeleton } from "@/components/ui/skeleton";
import { SheetHeader } from "@/components/ui/sheet-header";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { EXTENSION_TYPE_LABELS } from "@/constants/labels";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser } from "@/lib/use-current-user";
import { useKeyboardShown } from "@/lib/use-keyboard-shown";
import { useNow } from "@/lib/use-now";

import { CriteriaTicks, ProofLink } from "./review-panel";
import { extensionVerdict, useExtensionDecision } from "./use-extension-decision";
import { useReviewDecision } from "./use-review-decision";
import { taskFacts, useTaskData, type TaskExtensions, type TaskReviews } from "./use-task-state";
import type { ToAnswer } from "./use-to-check";

/** Where the card leads once it has closed: the task's page, or an idea's plan to fill in. */
export type AnswerNext = "task" | "plan";

type Loaded = {
  data: NonNullable<ReturnType<typeof useTaskData>["data"]>;
  extensions: TaskExtensions;
  reviews: TaskReviews;
  windowHours: number;
};

/**
 * One thing waiting for your answer, answered without leaving the list: what was said, then yes, or
 * no with a reason. The same decisions as on the task's page (use-review-decision.ts,
 * use-extension-decision.ts), so the two can't drift apart. It closes once the answer is saved.
 */
export function AnswerSheet({
  answer,
  onNext,
  onClose,
}: {
  answer: Exclude<ToAnswer, { kind: "live" }>;
  onNext: (next: AnswerNext) => void;
  onClose: () => void;
}): JSX.Element {
  return (
    <Sheet onClose={onClose}>
      <Loader answer={answer} onNext={onNext} />
    </Sheet>
  );
}

function Loader({
  answer,
  onNext,
}: {
  answer: Exclude<ToAnswer, { kind: "live" }>;
  onNext: (next: AnswerNext) => void;
}): JSX.Element {
  const { data, extensions, reviews, windowHours } = useTaskData(answer.taskId);
  if (!data || extensions === undefined || reviews === undefined) {
    return (
      <View style={{ height: 260, paddingHorizontal: 20, paddingTop: 24 }}>
        <ListSkeleton rows={3} />
      </View>
    );
  }
  return (
    <Ready kind={answer.kind} loaded={{ data, extensions, reviews, windowHours }} onNext={onNext} />
  );
}

/** Keeps what the card opened with: once answered, the request is gone before the card is. */
function Ready({
  kind,
  loaded,
  onNext,
}: {
  kind: "review" | "extension" | "idea";
  loaded: Loaded;
  onNext: (next: AnswerNext) => void;
}): JSX.Element {
  const [first] = useState(loaded);
  if (kind === "review" && first.reviews.pending !== null) {
    return <ReviewAnswer loaded={first} pending={first.reviews.pending} onNext={onNext} />;
  }
  const request = first.extensions.requests.find((r) => r.status === "pending");
  if (kind === "extension" && request !== undefined) {
    return <ExtensionAnswer loaded={first} pending={request} onNext={onNext} />;
  }
  if (kind === "idea" && first.data.task.status === "proposed") {
    return <IdeaAnswer loaded={first} onNext={onNext} />;
  }
  return <Frame name="?" title={first.data.task.title} line="Someone has already answered this." />;
}

function ReviewAnswer({
  loaded: { data, reviews },
  pending,
  onNext,
}: {
  loaded: Loaded;
  pending: NonNullable<TaskReviews["pending"]>;
  onNext: (next: AnswerNext) => void;
}): JSX.Element {
  const { task } = data;
  const now = useNow();
  const { close } = useSheet();
  const isOwner = useSignedInUser()._id === task.ownerId;
  const decision = useReviewDecision({ task, reviews, pending, isOwner, onDone: close });
  const { peer, who, allTicked, busy, error, note, setNote } = decision;
  return (
    <Frame
      name={pending.submitter?.name ?? "?"}
      title={task.title}
      line={`${who} ${peer ? "asked for a code review" : "finished it"}, ${shortDay(pending._creationTime, now)}`}
      onOpen={() => onNext("task")}
      answer={{
        yes: "Approve",
        no: "Ask for changes",
        canSayYes: peer || allTicked,
        why: peer || allTicked ? null : "Tick everything that's done to approve it.",
        reasonLabel: "What needs changing",
        reasonHint: "e.g. The second one isn't done yet",
        maxLength: REVIEW_LIMITS.note,
        note,
        setNote,
        busy,
        error,
        send: decision.send,
        reset: decision.cancel,
      }}
    >
      {pending.note !== "" ? <LongText text={pending.note} /> : null}
      {pending.proofUrl !== undefined ? <ProofLink url={pending.proofUrl} /> : null}
      {peer ? null : (
        <CriteriaTicks
          criteria={task.acceptanceCriteria}
          ticks={decision.ticks}
          onToggle={decision.toggleTick}
        />
      )}
    </Frame>
  );
}

function ExtensionAnswer({
  loaded: { data, extensions, windowHours },
  pending,
  onNext,
}: {
  loaded: Loaded;
  pending: TaskExtensions["requests"][number];
  onNext: (next: AnswerNext) => void;
}): JSX.Element {
  const { task, feature } = data;
  const c = usePageColors();
  const now = useNow();
  const myId = useSignedInUser()._id;
  const { close } = useSheet();
  const decision = useExtensionDecision({
    pending,
    featureDeadline: feature.deadline,
    windowHours,
    myId,
    now,
    onDone: close,
  });
  const { who, until, late, movesFeature, busy, error, note, setNote } = decision;
  const { approveBlock } = taskFacts(task, feature, extensions, myId, now);
  const quiet = { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted } as const;
  return (
    <Frame
      name={pending.requester?.name ?? "?"}
      title={task.title}
      line={`${who} wants until ${until}`}
      onOpen={() => onNext("task")}
      answer={{
        yes: "Approve",
        no: "Decline",
        canSayYes: approveBlock === null,
        why: approveBlock,
        reasonLabel: "Your reason",
        reasonHint: "e.g. The launch date is fixed",
        maxLength: 1000,
        note,
        setNote,
        busy,
        error,
        send: decision.send,
        reset: decision.cancel,
      }}
    >
      <LongText text={pending.reason} />
      <View style={{ gap: 4 }}>
        <Text style={quiet}>
          {EXTENSION_TYPE_LABELS[pending.type]}
          {task.deadline === undefined ? "" : `. Due ${shortDay(task.deadline, now)} now.`}
        </Text>
        <Text style={quiet}>{extensionVerdict(task.countsAsLate, late)}</Text>
        {movesFeature ? <Text style={quiet}>The feature&apos;s deadline moves too.</Text> : null}
      </View>
    </Frame>
  );
}

function IdeaAnswer({
  loaded: { data },
  onNext,
}: {
  loaded: Loaded;
  onNext: (next: AnswerNext) => void;
}): JSX.Element {
  const { task, feature } = data;
  const c = usePageColors();
  const { close } = useSheet();
  const toast = useToast();
  const decline = useMutation(api.tasks.declineProposal);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(approve: boolean) {
    if (approve) {
      onNext("plan");
      close();
      return;
    }
    if (note.trim() === "") {
      setError("Say why, so they know.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await decline({ taskId: task._id, reason: note });
      toast("Idea declined");
      close();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Frame
      name={task.proposer?.name ?? "?"}
      title={task.title}
      line={`${firstName(task.proposer?.name)}'s idea for ${feature.title}`}
      onOpen={() => onNext("task")}
      answer={{
        yes: "Approve",
        no: "Decline",
        canSayYes: true,
        why: null,
        reasonLabel: "Your reason",
        reasonHint: "e.g. Not for this version",
        maxLength: 1000,
        note,
        setNote,
        busy,
        error,
        send: (approve) => void send(approve),
        reset: () => {
          setNote("");
          setError(null);
        },
      }}
    >
      {task.description !== "" ? <LongText text={task.description} /> : null}
      <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted }}>
        If you approve it, you choose who does it and by when.
      </Text>
    </Frame>
  );
}

type Answering = {
  yes: string;
  no: string;
  canSayYes: boolean;
  /** Why yes isn't possible (yet). */
  why: string | null;
  reasonLabel: string;
  reasonHint: string;
  maxLength: number;
  note: string;
  setNote: (note: string) => void;
  busy: boolean;
  error: string | null;
  send: (approve: boolean) => void;
  /** Back from the reason: clears it and any error. */
  reset: () => void;
};

/** The card's shape, the same for every kind: who and what, the words, yes, no, the full task. */
function Frame({
  name,
  title,
  line,
  answer,
  onOpen,
  children,
}: {
  name: string;
  title: string;
  line: string;
  answer?: Answering;
  onOpen?: () => void;
  children?: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  const { close, setLocked } = useSheet();
  const isOffline = useIsOffline();
  const [isSayingNo, setIsSayingNo] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const busy = answer?.busy === true;

  // No swiping it away while it's saving (offline it can always close).
  useEffect(() => {
    setLocked(busy && !isOffline);
    return () => setLocked(false);
  }, [busy, isOffline, setLocked]);

  const send = (approve: boolean) => {
    if (isOffline) {
      setBlocked(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setBlocked(null);
    answer?.send(approve);
  };

  return (
    <View style={{ flexShrink: 1, paddingBottom: (keyboard ? 0 : insets.bottom) + 12 }}>
      <SheetHeader
        leading={<Avatar size={46} name={name} />}
        title={title}
        note={line}
        isBusy={busy && !isOffline}
      />
      <SheetScrollView
        contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingBottom: 18 }}
      >
        {children}
        {answer !== undefined && isSayingNo ? (
          <Field
            label={answer.reasonLabel}
            value={answer.note}
            onChangeText={answer.setNote}
            placeholder={answer.reasonHint}
            maxLength={answer.maxLength}
            multiline
            autoFocus
          />
        ) : null}
      </SheetScrollView>
      <View style={{ gap: 10, paddingHorizontal: 20 }}>
        <FormError message={blocked ?? answer?.error ?? null} />
        {answer === undefined ? (
          <PillButton label="Done" variant="secondary" onPress={close} />
        ) : isSayingNo ? (
          <>
            <PillButton label={answer.no} isLoading={busy} onPress={() => send(false)} />
            <PillButton
              label="Back"
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                setIsSayingNo(false);
                setBlocked(null);
                answer.reset();
              }}
            />
          </>
        ) : (
          <>
            {answer.why !== null ? (
              <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
                {answer.why}
              </Text>
            ) : null}
            <PillButton
              label={answer.yes}
              isDisabled={!answer.canSayYes}
              isLoading={busy}
              onPress={() => send(true)}
            />
            <PillButton
              label={answer.no}
              variant="secondary"
              isDisabled={busy}
              onPress={() => setIsSayingNo(true)}
            />
            {onOpen !== undefined ? (
              <LinkButton
                label="Open the task"
                onPress={() => {
                  if (busy) return;
                  onOpen();
                  close();
                }}
              />
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}
