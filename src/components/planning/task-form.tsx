import { useQuery } from "convex/react";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { endOfDayGmt, formatDeadline, toDateOnly } from "@convex/lib/dates";
import { reviewersOf } from "@convex/lib/reviewers";
import { isLateExtension } from "@convex/lib/lateRule";
import { MAX_REVIEWERS, MAX_TASK_PEOPLE } from "@convex/lib/constants";
import type { ExtensionType, TaskKind, TaskPriority } from "@convex/lib/validators";

import { firstName } from "@/components/board/task-lines";
import { useIsOffline } from "@/components/offline-banner";
import { Avatar } from "@/components/people/avatar";
import { Screen } from "@/components/screen";
import { hoursLabel } from "@/components/team-rules/rules";
import { Note } from "@/components/ui/note";
import { PillButton } from "@/components/ui/pill-button";
import { WarningNote } from "@/components/ui/save-sheet";
import { symbols } from "@/components/ui/sym";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import {
  KIND_ORDER,
  PRIORITY_ORDER,
  TASK_KIND_LABELS,
  TASK_PRIORITY_LABELS,
} from "@/constants/labels";
import { getErrorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";

import { CriteriaEditor } from "./criteria-editor";
import { DateField } from "./date-field";
import { Field } from "./field";
import { FormError } from "./form-error";
import { MultiPicker, OptionPicker } from "./option-picker";
import { useUnsavedGuard } from "./use-unsaved-guard";

export type TaskFormValues = {
  featureId: Id<"features"> | null;
  title: string;
  description: string;
  kind: TaskKind;
  acceptanceCriteria: string[];
  priority: TaskPriority;
  /** Who it's for. More than one, when making it: a task each. */
  ownerIds: Id<"users">[];
  /** Who reviews the code; any one of them decides. */
  reviewerIds: Id<"users">[];
  /** Reviews the code of the reviewer, when it's for them too: nobody reviews their own. */
  secondReviewerId: Id<"users"> | null;
  deadline: string; // "YYYY-MM-DD"
};

export const EMPTY_TASK: TaskFormValues = {
  featureId: null,
  title: "",
  description: "",
  kind: "code",
  acceptanceCriteria: [""],
  priority: "medium",
  ownerIds: [],
  reviewerIds: [],
  secondReviewerId: null,
  deadline: "",
};

/** Whether the only reviewer is also one of several it's for, so their own code needs someone else. */
function needsSecondReviewer({ kind, ownerIds, reviewerIds }: TaskFormValues): boolean {
  return (
    kind === "code" &&
    ownerIds.length > 1 &&
    reviewerIds.length === 1 &&
    ownerIds.includes(reviewerIds[0])
  );
}

/** Who reviews this person's code: everyone chosen but them. */
function reviewersFor(values: TaskFormValues, ownerId: Id<"users">) {
  if (values.kind !== "code") return {};
  const others = values.reviewerIds.filter((id) => id !== ownerId);
  if (others.length === 0 && values.secondReviewerId !== null) others.push(values.secondReviewerId);
  const [peerReviewerId, ...alsoReviewerIds] = others;
  return { peerReviewerId, alsoReviewerIds };
}

/** The others it's also for, as `tasks.create/approveProposal` take them: a task each. */
export function toAlsoFor(values: TaskFormValues) {
  return values.ownerIds.slice(1).map((ownerId) => ({ ownerId, ...reviewersFor(values, ownerId) }));
}

/** Form values → the plan arguments `tasks.create/update/approveProposal` take. */
export function toTaskPlan(values: TaskFormValues) {
  const [ownerId] = values.ownerIds;
  if (ownerId === undefined) throw new Error("Owner is required.");
  return {
    title: values.title,
    description: values.description,
    kind: values.kind,
    acceptanceCriteria: values.acceptanceCriteria,
    ownerId,
    ...reviewersFor(values, ownerId),
    deadline: values.deadline,
    priority: values.priority,
  };
}

/** A task document → form values, for editing or approving it. */
export function taskToFormValues(task: Doc<"tasks">): TaskFormValues {
  return {
    featureId: task.featureId,
    title: task.title,
    description: task.description,
    kind: task.kind,
    acceptanceCriteria: task.acceptanceCriteria.length > 0 ? task.acceptanceCriteria : [""],
    priority: task.priority,
    ownerIds: task.ownerId !== undefined ? [task.ownerId] : [],
    reviewerIds: reviewersOf(task),
    secondReviewerId: null,
    deadline: task.deadline !== undefined ? toDateOnly(task.deadline) : "",
  };
}

/**
 * - create / edit / approve (admin): the full plan — owner, reviewer, deadline, criteria.
 * - propose (anyone): what and why; the admin assigns owner and deadline on approval.
 */
export type TaskFormMode = "create" | "edit" | "approve" | "propose";

const TITLES: Record<TaskFormMode, string> = {
  create: "New task",
  edit: "Edit task",
  approve: "Approve idea",
  propose: "Suggest a task",
};

const SUBMIT_LABELS: Record<TaskFormMode, string> = {
  create: "Create task",
  edit: "Save changes",
  approve: "Approve task",
  propose: "Send idea",
};

export function TaskForm({
  mode,
  initial,
  lockFeature = false,
  deadlineLockedReason,
  deadlineMove,
  onSubmit,
}: {
  mode: TaskFormMode;
  initial: TaskFormValues;
  /** The feature can't be changed (editing, approving, or opened from a feature page). */
  lockFeature?: boolean;
  /** Set when the deadline can't be changed here; shown under the date (e.g. an admin's task). */
  deadlineLockedReason?: string;
  /**
   * Editing a task that has started: moving its deadline later needs a reason (scope change or
   * other) and is judged by the late rule, like a request for more time.
   */
  deadlineMove?: { current: number; windowHours: number; alreadyLate: boolean };
  onSubmit: (values: TaskFormValues, deadlineChangeType?: ExtensionType) => Promise<void>;
}): JSX.Element {
  const features = useQuery(api.features.list);
  const users = useQuery(api.users.list);
  const [values, setValues] = useState(initial);
  const now = useNow();
  const today = toDateOnly(now);
  const [moveType, setMoveType] = useState<ExtensionType | null>(null);
  const picked = values.deadline === "" ? null : endOfDayGmt(values.deadline);
  // A started task moved later: say why, and see whether it counts as late.
  const movingLater =
    deadlineMove !== undefined && picked !== null && picked > deadlineMove.current;
  const moveIsLate =
    movingLater &&
    moveType !== null &&
    isLateExtension({
      type: moveType,
      requestedAt: now,
      currentDeadline: deadlineMove.current,
      windowHours: deadlineMove.windowHours,
    });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isPlanning = mode !== "propose";
  // A task that exists has one owner; making one, it can be for several people, a task each.
  const canBeForMany = mode === "create" || mode === "approve";
  const count = isPlanning ? values.ownerIds.length : 0;
  const guard = useUnsavedGuard(initial, values);
  const isOffline = useIsOffline();

  const feature = features?.find((f) => f._id === values.featureId);
  // No day is left to choose. (A task that has a deadline already can keep it.)
  const noDaysLeft =
    feature !== undefined && canBeForMany && toDateOnly(feature.deadline) < today
      ? `This feature's own deadline (${formatDeadline(feature.deadline, now)}) has passed. Move that first, then come back to this.`
      : null;
  const openFeatures = (features ?? []).filter(
    (f) => f.status !== "shipped" || f._id === values.featureId
  );
  // Loaded, and nothing to put a task in: say so now rather than at submit.
  const noOpenFeature = features !== undefined && openFeatures.length === 0;
  const activeUsers = (users ?? []).filter((u) => u.isActive);
  const reviewerName = firstName(activeUsers.find((u) => u._id === values.reviewerIds[0])?.name);
  const userOptions = activeUsers.map((u) => ({
    value: u._id,
    label: u.name,
    description: u.title,
    leading: <Avatar size={36} name={u.name} />,
  }));

  function set<K extends keyof TaskFormValues>(field: K, value: TaskFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }));
  }

  function validate(): string | null {
    if (values.featureId === null) return "Choose the feature this task belongs to.";
    if (values.title.trim() === "") return "Give the task a name.";
    if (!isPlanning && values.description.trim() === "") {
      return "Say what it is so the admin can decide.";
    }
    if (isPlanning) {
      if (values.acceptanceCriteria.every((c) => c.trim() === "")) {
        return "Say when it's done: at least one check.";
      }
      if (count === 0) return canBeForMany ? "Choose who it's for." : "Choose who owns this task.";
      if (count > MAX_TASK_PEOPLE) {
        return `A task can go to up to ${MAX_TASK_PEOPLE} people at once.`;
      }
      if (values.kind === "code" && values.reviewerIds.length === 0) {
        return "Code tasks need someone to review the code.";
      }
      if (values.reviewerIds.length > MAX_REVIEWERS) {
        return `Choose up to ${MAX_REVIEWERS} people to review the code.`;
      }
      if (
        values.kind === "code" &&
        count === 1 &&
        values.reviewerIds.every((id) => id === values.ownerIds[0])
      ) {
        return "Someone other than the owner has to review the code.";
      }
      if (
        needsSecondReviewer(values) &&
        (values.secondReviewerId === null || values.secondReviewerId === values.reviewerIds[0])
      ) {
        return `Choose who reviews ${reviewerName}'s code: nobody reviews their own.`;
      }
      if (noDaysLeft !== null) return noDaysLeft;
      if (values.deadline === "") return "Pick a deadline.";
      if (movingLater && moveType === null) {
        return "Say why the deadline moves: the work grew, or something else.";
      }
    }
    return null;
  }

  async function submit() {
    const problem = validate();
    if (problem !== null) {
      setError(problem);
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSubmitting(true);
    guard.markSaving();
    try {
      await onSubmit(values, movingLater && moveType !== null ? moveType : undefined);
    } catch (e) {
      setError(getErrorMessage(e));
      guard.markFailed();
    } finally {
      // Also after a save, in case the screen stays open (nothing to go back to).
      setIsSubmitting(false);
    }
  }

  return (
    <Screen
      isForm
      title={TITLES[mode]}
      footer={
        // The error sits right above the button, where the eye is after tapping it.
        <View className="gap-3">
          <FormError message={error} />
          <PillButton
            label={
              count > 1
                ? mode === "approve"
                  ? `Approve for ${count} people`
                  : `Create ${count} tasks`
                : SUBMIT_LABELS[mode]
            }
            onPress={submit}
            isLoading={isSubmitting}
            isDisabled={noOpenFeature}
          />
        </View>
      }
    >
      {mode === "propose" ? (
        <Note>An admin chooses who does it and by when, then it goes on the Board.</Note>
      ) : null}

      <OptionPicker
        label="Feature"
        value={values.featureId}
        options={openFeatures.map((f) => ({
          value: f._id,
          label: f.title,
          description: `Due ${formatDeadline(f.deadline)}`,
        }))}
        onChange={(id) => set("featureId", id)}
        placeholder={features === undefined ? "Loading…" : "Choose a feature"}
        isDisabled={lockFeature}
        emptyMessage={
          features === undefined ? "Loading…" : "No features are open yet. An admin adds one first."
        }
      />
      {noOpenFeature ? (
        <Note>No features are open yet. An admin needs to add one before tasks can go in it.</Note>
      ) : null}

      <Field
        label="Name"
        value={values.title}
        onChangeText={(text) => set("title", text)}
        placeholder="e.g. Build the sign-up API"
      />
      <Field
        label={isPlanning ? "What is it? (optional)" : "What is it?"}
        value={values.description}
        onChangeText={(text) => set("description", text)}
        placeholder={isPlanning ? "Anything the owner should know" : "What and why?"}
        multiline
      />

      <OptionPicker
        label="Type"
        value={values.kind}
        options={KIND_ORDER.map((k) => ({ value: k, label: TASK_KIND_LABELS[k] }))}
        placeholder="Choose a type"
        onChange={(kind) => set("kind", kind)}
      />
      <OptionPicker
        label="Priority"
        value={values.priority}
        options={PRIORITY_ORDER.map((p) => ({ value: p, label: TASK_PRIORITY_LABELS[p] }))}
        placeholder="Choose a priority"
        onChange={(priority) => set("priority", priority)}
      />

      <CriteriaEditor
        value={values.acceptanceCriteria}
        onChange={(criteria) => set("acceptanceCriteria", criteria)}
        label="Done when"
        hint="What gets ticked off before it's done. One thing per line."
      />

      {isPlanning ? (
        <View className="gap-6">
          {canBeForMany ? (
            <MultiPicker
              label="Who's it for?"
              value={values.ownerIds}
              options={userOptions}
              all={{ label: "Everyone", leading: <Avatar size={36} symbol={symbols.people} /> }}
              onChange={(ids) => set("ownerIds", ids)}
              placeholder={users === undefined ? "Loading…" : "Choose one person or more"}
              emptyMessage={users === undefined ? "Loading…" : "Nobody on the team yet."}
              hint={
                count > 1
                  ? `${count} people. Each gets their own task, with their own progress.`
                  : undefined
              }
            />
          ) : (
            <OptionPicker
              label="Owner"
              value={values.ownerIds[0] ?? null}
              options={userOptions}
              onChange={(id) => set("ownerIds", [id])}
              placeholder={users === undefined ? "Loading…" : "Choose the owner"}
              emptyMessage={users === undefined ? "Loading…" : "Nobody on the team yet."}
            />
          )}
          {values.kind === "code" ? (
            <MultiPicker
              label="Who reviews the code?"
              value={values.reviewerIds}
              // The only owner can't; one of several can, for the others.
              options={userOptions.filter((o) => count > 1 || o.value !== values.ownerIds[0])}
              onChange={(ids) => set("reviewerIds", ids)}
              placeholder="Choose one person or more"
              hint={
                values.reviewerIds.length > 1
                  ? "Any one of them can approve it, before it goes to be checked."
                  : "Before it goes to be checked."
              }
            />
          ) : null}
          {needsSecondReviewer(values) ? (
            <OptionPicker
              label={`Who reviews ${reviewerName}'s code?`}
              value={values.secondReviewerId}
              options={userOptions.filter((o) => o.value !== values.reviewerIds[0])}
              onChange={(id) => set("secondReviewerId", id)}
              placeholder="Choose someone else"
              hint="Nobody reviews their own."
            />
          ) : null}
          {noDaysLeft !== null ? (
            <Note>{noDaysLeft}</Note>
          ) : (
            <DateField
              label="Deadline"
              value={values.deadline}
              onChange={(date) => set("deadline", date)}
              minimumDate={today}
              maximumDate={feature !== undefined ? toDateOnly(feature.deadline) : undefined}
              isDisabled={deadlineLockedReason !== undefined}
              hint={
                deadlineLockedReason ??
                (feature !== undefined
                  ? `On or before the feature's deadline (${formatDeadline(feature.deadline)}).`
                  : undefined)
              }
            />
          )}
          {movingLater && deadlineMove !== undefined ? (
            <View className="gap-3">
              <OptionPicker
                label="Why the deadline moves"
                value={moveType}
                options={[
                  { value: "scope_change", label: "The work grew" },
                  { value: "other", label: "Something else" },
                ]}
                placeholder="Choose the reason"
                onChange={setMoveType}
              />
              <Note>
                The task has started, so a later deadline counts like a request for more time: if
                the work grew it stays on time, as long as it&apos;s more than{" "}
                {hoursLabel(deadlineMove.windowHours)} before the deadline.
              </Note>
              {deadlineMove.alreadyLate ? (
                <Note>The task already counts as late; this doesn&apos;t change that.</Note>
              ) : moveIsLate ? (
                <WarningNote text="Saving this counts the task as late." />
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}
