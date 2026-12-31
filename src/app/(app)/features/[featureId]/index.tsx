import { useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatDeadline } from "@convex/lib/dates";

import { featureProgress, plural } from "@/components/board/board-stats";
import { featureTaskLines, firstName } from "@/components/board/task-lines";
import { featureTeam, teamRole } from "@/components/feature/feature-team";
import { ShipSheet } from "@/components/feature/ship-sheet";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { LineList } from "@/components/ui/line-list";
import { PeopleStack } from "@/components/ui/people-stack";
import { LinkButton, PillButton } from "@/components/ui/pill-button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Note } from "@/components/ui/note";
import { RoundButton } from "@/components/ui/round-button";
import { Fact, LongText, Section } from "@/components/ui/section";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { FEATURE_STATUS_LABELS } from "@/constants/labels";
import { useCan } from "@/lib/use-can";
import { useNow } from "@/lib/use-now";

/**
 * A feature: when it's due and how far it's got, its tasks, ideas waiting for approval, who's on
 * it, then what it is. The main button adds a task (a member proposes one), or marks the feature
 * live once everything is verified.
 */
export default function FeatureScreen(): JSX.Element {
  const { featureId } = useLocalSearchParams<{ featureId: Id<"features"> }>();
  const data = useQuery(api.features.get, { featureId });
  const router = useRouter();
  const now = useNow();
  const c = usePageColors();
  const canMake = useCan("work", "do");
  const canEdit = useCan("work", "edit");
  const [shipping, setShipping] = useState(false);

  if (data === undefined || data === null) {
    return (
      <DetailPage>
        {data === null ? (
          <PageNotFound message="This feature doesn't exist." />
        ) : (
          <PageLoading shape="detail" />
        )}
      </DetailPage>
    );
  }

  const { feature, createdBy, tasks, proposals } = data;
  const progress = featureProgress(tasks);
  const team = featureTeam(tasks);
  const isShipped = feature.status === "shipped";
  const isLate = !isShipped && feature.deadline <= now;
  const openTask = (taskId: string) =>
    router.push({ pathname: "/tasks/[taskId]", params: { taskId } });
  const newTask = () => router.push({ pathname: "/tasks/new", params: { featureId: feature._id } });
  const addLabel = canMake ? "Add a task" : "Suggest a task";
  const isAllDone = canEdit && feature.status === "internal_testing";
  // The server refuses while an idea is waiting: a live feature takes no new work.
  const canShip = isAllDone && proposals.length === 0;

  return (
    <DetailPage
      title={feature.title}
      action={
        canEdit ? (
          <RoundButton
            symbol={symbols.write}
            label="Edit feature"
            onPress={() =>
              router.push({
                pathname: "/features/[featureId]/edit",
                params: { featureId: feature._id },
              })
            }
          />
        ) : undefined
      }
      footer={
        isShipped ? undefined : canShip ? (
          <View style={{ gap: 4 }}>
            <PillButton label="Mark as live" onPress={() => setShipping(true)} />
            <LinkButton label={addLabel} onPress={newTask} />
          </View>
        ) : (
          <PillButton label={addLabel} onPress={newTask} />
        )
      }
    >
      <View style={{ gap: 30 }}>
        <View style={{ gap: 14, marginTop: -10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 32 }}>
            <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>
              <Text style={{ color: isLate ? c.danger : c.muted }}>
                {isShipped ? "Live" : `Due ${formatDeadline(feature.deadline, now)}`}
              </Text>
              {progress.total === 0 ? "" : `, ${progress.verified} of ${progress.total} done`}
            </Text>
            <PeopleStack
              size={32}
              people={team.map(({ user: person }) => ({ id: person._id, name: person.name }))}
            />
          </View>
          <View accessible accessibilityLabel={`${progress.percent} percent done`}>
            <ProgressBar percent={progress.percent} height={8} track={c.panelHigh} fill={c.text} />
          </View>
        </View>

        <Section title="Tasks" aside={tasks.length > 0 ? String(tasks.length) : undefined}>
          <LineList
            lines={featureTaskLines(tasks, now, openTask)}
            shown={4}
            empty={isShipped ? "No tasks." : `No tasks yet. Use “${addLabel}” below.`}
          />
        </Section>

        {proposals.length > 0 ? (
          <Section title="Waiting for approval" aside={String(proposals.length)}>
            <LineList
              lines={proposals.map((task) => ({
                key: task._id,
                name: task.proposer?.name ?? "?",
                title: task.title,
                detail: `${firstName(task.proposer?.name)}, new task idea`,
                onPress: () => openTask(task._id),
              }))}
              shown={3}
              empty=""
            />
            {isAllDone ? <Note>Answer these first, then the feature can go live.</Note> : null}
          </Section>
        ) : null}

        {team.length > 0 ? (
          <Section title="People" aside={String(team.length)}>
            <LineList
              lines={team.map((member) => ({
                key: member.user._id,
                name: member.user.name,
                title: member.user.name,
                detail: teamRole(member),
                aside:
                  member.owns.length > 0
                    ? plural(member.owns.length, "task")
                    : plural(member.reviews.length, "review"),
                onPress: () =>
                  router.push({
                    pathname: "/features/[featureId]/people/[userId]",
                    params: { featureId: feature._id, userId: member.user._id },
                  }),
              }))}
              shown={3}
              empty=""
            />
          </Section>
        ) : null}

        {feature.description !== "" ? (
          <Section title="What is it?">
            <LongText text={feature.description} />
          </Section>
        ) : null}
        {feature.expectedResult !== "" ? (
          <Section title="Done when">
            <LongText text={feature.expectedResult} />
          </Section>
        ) : null}

        <Section title="Details">
          <Fact label="Stage" value={FEATURE_STATUS_LABELS[feature.status]} isFirst />
          <Fact label="Planned by" value={createdBy?.name ?? "An admin"} />
          {feature.sourceNote !== "" ? <Fact label="Agreed at" value={feature.sourceNote} /> : null}
        </Section>
      </View>
      {shipping ? (
        <ShipSheet
          featureId={feature._id}
          title={feature.title}
          onClose={() => setShipping(false)}
        />
      ) : null}
    </DetailPage>
  );
}
