import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import type { Id } from "@convex/_generated/dataModel";
import { relativeDay, shortDay } from "@convex/lib/dates";
import { isPlanLocked } from "@convex/lib/validators";
import type { UserSummary } from "@convex/lib/views";

import { isOverdue } from "@/components/board/board-stats";
import { CriteriaList } from "@/components/task/criteria-list";
import { decidedBy } from "@/components/task/deciders";
import { ExtensionPanel } from "@/components/task/extension-panel";
import { ExtensionSheet } from "@/components/task/extension-sheet";
import { ReviewPanel } from "@/components/task/review-panel";
import { ReviewSheet } from "@/components/task/review-sheet";
import { OwnerActions, ProposalActions } from "@/components/task/task-actions";
import { TaskHistory } from "@/components/task/task-history";
import { TaskBanner } from "@/components/task/task-panels";
import { UpdateSheet } from "@/components/task/update-sheet";
import {
  reviewerWords,
  lockedNote,
  nextReviewStep,
  reviewBlocker,
  taskFacts,
  useTaskData,
} from "@/components/task/use-task-state";
import { verifiedBy } from "@/components/task/verifiers";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { clampPercent, ProgressBar } from "@/components/ui/progress-bar";
import { RoundButton } from "@/components/ui/round-button";
import { Fact, LongText, Section } from "@/components/ui/section";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { TASK_KIND_LABELS, TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from "@/constants/labels";
import { useCan } from "@/lib/use-can";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

/**
 * A task: anything waiting for a decision first, then the facts (owner, due, status, progress),
 * when it's done, what it is, and its comments and history. The owner's next step is the button
 * at the bottom; an admin edits it from the top right. The rarer facts wait behind "More details".
 */
export default function TaskScreen(): JSX.Element {
  const { taskId } = useLocalSearchParams<{ taskId: Id<"tasks"> }>();
  const { data, extensions, reviews, windowHours } = useTaskData(taskId);
  const user = useSignedInUser();
  const router = useRouter();
  const canAnswer = useCan("work", "do");
  const canEdit = useCan("work", "edit");
  const c = usePageColors();
  const now = useNow();
  const [open, setOpen] = useState<"update" | "extend" | "peer" | "submit" | null>(null);
  const [showMore, setShowMore] = useState(false);

  // Everything at once: a panel or a button that comes in late moves the page under your thumb.
  if (!data || extensions === undefined || reviews === undefined) {
    return (
      <DetailPage>
        {data === null ? (
          <PageNotFound message="This task doesn't exist." />
        ) : (
          <PageLoading shape="detail" />
        )}
      </DetailPage>
    );
  }

  const { task, feature } = data;
  const { isProposal, isDeclined, isLive, canUpdate, pending, hasPending, cantAsk, approveBlock } =
    taskFacts(task, feature, extensions, user._id, now);
  const step = nextReviewStep(reviews);
  // No review button right now (blocked, no reviewer or verifier…): say why.
  const notes = [
    canUpdate && !hasPending ? cantAsk : null,
    reviewBlocker(task, reviews, canUpdate),
    canEdit && isPlanLocked(task.status) ? lockedNote(task.status) : null,
  ].filter((note) => note !== null);
  const edit = () =>
    router.push({ pathname: "/tasks/[taskId]/edit", params: { taskId: task._id } });
  const openPerson = (person: UserSummary | null) =>
    person === null
      ? undefined
      : () =>
          router.push({
            pathname: "/features/[featureId]/people/[userId]",
            params: { featureId: feature._id, userId: person._id },
          });

  const isVerified = task.status === "verified";
  const isLate = isOverdue(task, now);
  const percent = isVerified ? 100 : clampPercent(task.progress);
  const due =
    task.deadline === undefined
      ? "Set once it's approved"
      : isVerified
        ? shortDay(task.deadline, now)
        : `${shortDay(task.deadline, now)}, ${relativeDay(task.deadline, now)}`;
  const movedFrom =
    task.originalDeadline !== undefined && task.originalDeadline !== task.deadline
      ? task.originalDeadline
      : undefined;

  return (
    <DetailPage
      title={task.title}
      subtitle={feature.title}
      onSubtitlePress={() =>
        router.push({ pathname: "/features/[featureId]", params: { featureId: feature._id } })
      }
      subtitleHint="Opens the feature"
      action={
        canEdit && isLive && !isPlanLocked(task.status) ? (
          <RoundButton symbol={symbols.write} label="Edit task" onPress={edit} />
        ) : undefined
      }
      footer={
        canUpdate ? (
          <OwnerActions
            canExtend={!hasPending && cantAsk === null && task.deadline !== undefined}
            onUpdate={() => setOpen("update")}
            onExtend={() => setOpen("extend")}
            review={
              step === null
                ? null
                : {
                    label: step === "peer" ? "Get it reviewed" : "Send to be checked",
                    // The next step is the main one once the work is done, or its code approved.
                    isMain: task.progress >= 100 || (step === "submit" && task.kind === "code"),
                    onPress: () => setOpen(step),
                  }
            }
          />
        ) : undefined
      }
    >
      <View style={{ gap: 28 }}>
        {isDeclined ? (
          <TaskBanner
            isDanger
            title="Idea declined"
            body={task.declineReason ?? "No reason given."}
          />
        ) : null}
        {isProposal ? (
          <TaskBanner
            title={canAnswer ? "Waiting for your answer" : "Waiting for an answer"}
            body={
              canAnswer
                ? "Approve it to choose the owner and deadline, or decline it with a reason."
                : "Whoever approves it chooses the owner and deadline."
            }
          />
        ) : null}
        {canAnswer && isProposal ? <ProposalActions taskId={task._id} onApprove={edit} /> : null}
        {isLive && extensions !== undefined && pending !== undefined ? (
          <ExtensionPanel
            key={pending._id}
            data={extensions}
            pending={pending}
            featureDeadline={feature.deadline}
            windowHours={windowHours}
            now={now}
            myId={user._id}
            alreadyLate={task.countsAsLate}
            approveBlock={approveBlock}
          />
        ) : null}
        {isLive && reviews !== undefined ? (
          <ReviewPanel
            key={reviews.pending?._id ?? "none"}
            task={task}
            reviews={reviews}
            now={now}
          />
        ) : null}

        <View>
          {isLive ? (
            <Fact
              isFirst
              person={task.owner !== null}
              label="Owner"
              value={task.owner?.name ?? "Nobody yet"}
              onPress={openPerson(task.owner)}
              hint="Shows their work on this feature"
            />
          ) : (
            <Fact
              isFirst
              person={task.proposer !== null}
              label="Suggested by"
              value={task.proposer?.name ?? "Someone"}
            />
          )}
          {isLive && task.kind === "code" ? (
            <Fact
              person={task.reviewers.length > 0}
              label={task.reviewers.length > 1 ? "Reviewers" : "Reviewer"}
              value={task.reviewers.map((user) => user.name).join(", ") || "Not set"}
              onPress={task.reviewers.length === 1 ? openPerson(task.reviewers[0]) : undefined}
              hint="Shows their work on this feature"
            />
          ) : null}
          {isDeclined ? null : <Fact label="Due" value={due} isLate={isLate} />}
          <Fact label="Status" value={TASK_STATUS_LABELS[task.status]} />
          {isLive ? (
            <Fact label="Progress" value={`${percent} percent`}>
              <ProgressBar
                percent={percent}
                height={8}
                track={c.panelHigh}
                fill={c.text}
                style={{ width: 110 }}
              />
              <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: c.text }}>
                {percent}%
              </Text>
            </Fact>
          ) : null}
          {showMore ? (
            <>
              <Fact label="Priority" value={TASK_PRIORITY_LABELS[task.priority]} />
              <Fact label="Type" value={TASK_KIND_LABELS[task.kind]} />
              {movedFrom !== undefined ? (
                <Fact label="First due" value={shortDay(movedFrom, now)} />
              ) : null}
              <Fact label="Feature due" value={shortDay(feature.deadline, now)} />
              {isVerified && task.verifiedAt !== undefined ? (
                <Fact label="Done" value={shortDay(task.verifiedAt, now)} />
              ) : null}
              {isLive && task.proposer !== null ? (
                <Fact person label="Suggested by" value={task.proposer.name} />
              ) : null}
            </>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowMore((more) => !more)}
            className="self-start active:opacity-60"
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: c.text }}>
              {showMore ? "Fewer details" : "More details"}
            </Text>
          </Pressable>
          {isLive && task.countsAsLate ? (
            <Text
              style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted }}
            >
              Counts as late: its deadline was moved close to when it was due, or not for a scope
              change.
            </Text>
          ) : null}
        </View>

        <Section
          title={isLive ? "Done when" : "Done when (suggested)"}
          aside={isVerified ? "All met" : undefined}
        >
          {task.acceptanceCriteria.length === 0 ? (
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>
              Nothing set yet.
            </Text>
          ) : (
            <CriteriaList criteria={task.acceptanceCriteria} verified={isVerified} />
          )}
        </Section>

        {task.description !== "" ? (
          <Section title="What is it?">
            <LongText text={task.description} />
          </Section>
        ) : null}

        {notes.map((note) => (
          <Text
            key={note}
            style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted }}
          >
            {note}
          </Text>
        ))}

        <TaskHistory taskId={task._id} canComment={!isDeclined} />
      </View>

      {open === "update" ? <UpdateSheet task={task} onClose={() => setOpen(null)} /> : null}
      {open === "peer" || open === "submit" ? (
        <ReviewSheet
          mode={open}
          taskId={task._id}
          reviewerName={reviewerWords(task)}
          verifierWords={reviews !== undefined ? verifiedBy(reviews.verifier) : undefined}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "extend" && task.deadline !== undefined ? (
        <ExtensionSheet
          taskId={task._id}
          deadline={task.deadline}
          featureDeadline={feature.deadline}
          windowHours={windowHours}
          decidedBy={extensions !== undefined ? decidedBy(extensions.decider) : "An admin decides."}
          alreadyLate={task.countsAsLate}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </DetailPage>
  );
}
