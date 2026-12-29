import { useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { taskLines } from "@/components/board/task-lines";
import { featureTeam } from "@/components/feature/feature-team";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { LineList } from "@/components/ui/line-list";
import { ListRow, RowIcon } from "@/components/ui/list-row";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Section } from "@/components/ui/section";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useCan } from "@/lib/use-can";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

/**
 * One person's work on one feature (from the feature's People): how far they've got, their tasks,
 * the code they review, and the way to their daily logs.
 */
export default function FeaturePersonScreen(): JSX.Element {
  const { featureId, userId } = useLocalSearchParams<{
    featureId: Id<"features">;
    userId: Id<"users">;
  }>();
  const data = useQuery(api.features.get, { featureId });
  const me = useSignedInUser();
  const seesLogs = useCan("logs", "see");
  const router = useRouter();
  const now = useNow();
  const c = usePageColors();

  if (data === undefined) {
    return (
      <DetailPage>
        <PageLoading shape="detail" />
      </DetailPage>
    );
  }
  const member =
    data === null ? undefined : featureTeam(data.tasks).find((m) => m.user._id === userId);
  if (data === null || member === undefined) {
    return (
      <DetailPage>
        <PageNotFound
          message={
            data === null
              ? "This feature doesn't exist."
              : "This person has no tasks on this feature any more."
          }
        />
      </DetailPage>
    );
  }

  const { feature } = data;
  const { user, owns, reviews, progress } = member;
  const openTask = (taskId: string) =>
    router.push({ pathname: "/tasks/[taskId]", params: { taskId } });

  return (
    <DetailPage
      title={user.name}
      subtitle={feature.title}
      onSubtitlePress={() =>
        router.push({ pathname: "/features/[featureId]", params: { featureId: feature._id } })
      }
      subtitleHint="Opens the feature"
    >
      <View style={{ gap: 30 }}>
        {owns.length > 0 ? (
          <View style={{ gap: 12 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>
              {progress.verified} of {owns.length} done
              {user.isActive ? "" : ", no longer on the team"}
            </Text>
            <View accessible accessibilityLabel={`${progress.percent} percent done`}>
              <ProgressBar
                percent={progress.percent}
                height={8}
                track={c.panelHigh}
                fill={c.text}
              />
            </View>
          </View>
        ) : null}

        {owns.length > 0 ? (
          <Section title="Tasks" aside={String(owns.length)}>
            <LineList lines={taskLines([{ feature, tasks: owns }], now, openTask, true)} empty="" />
          </Section>
        ) : null}
        {reviews.length > 0 ? (
          <Section title="Reviewing" aside={String(reviews.length)}>
            <LineList
              lines={taskLines([{ feature, tasks: reviews }], now, openTask)}
              shown={3}
              empty=""
            />
          </Section>
        ) : null}

        {seesLogs || user._id === me._id ? (
          <ListRow
            leading={<RowIcon symbol={symbols.tabLogs} />}
            leadingWidth={28}
            accessibilityLabel="Daily logs"
            isFirst
            minHeight={58}
            onPress={() =>
              router.push({ pathname: "/logs/[userId]", params: { userId: user._id } })
            }
          >
            <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, color: c.text }}>
              Daily logs
            </Text>
            <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />
          </ListRow>
        ) : null}
      </View>
    </DetailPage>
  );
}
