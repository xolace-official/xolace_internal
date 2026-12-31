import { usePaginatedQuery, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { ActivityIndicator, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { ActivityRow } from "@/components/activity/activity-row";
import { entryTarget, type ActivityItem } from "@/components/activity/describe";
import { useActivitySince } from "@/components/activity/use-activity-seen";
import { firstName } from "@/components/board/task-lines";
import { Avatar } from "@/components/people/avatar";
import { DetailPage, PageLoading } from "@/components/ui/detail-page";
import { EmptyState } from "@/components/ui/empty-state";
import { PillButton } from "@/components/ui/pill-button";
import { MenuRow, PopupMenu } from "@/components/ui/popup-menu";
import { RoundButton } from "@/components/ui/round-button";
import { symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { useNow } from "@/lib/use-now";

const PAGE = 12;

/**
 * What's new, from the bell on Profile: every change, who made it and when, newest first. Everyone
 * sees it (invite entries only reach admins: the server leaves them out for members). The button
 * at the top right shows only one person's; tap an entry to open its task or feature.
 */
export default function ActivityScreen(): JSX.Element {
  // Reading here counts as having looked: the dot on Profile goes.
  useActivitySince();
  const router = useRouter();
  const c = usePageColors();
  const now = useNow();
  const people = (useQuery(api.users.list) ?? []).filter((person) => person.isActive);
  const [actorId, setActorId] = useState<Id<"users"> | undefined>(undefined);
  const { results, status, loadMore } = usePaginatedQuery(
    api.activity.feed,
    actorId !== undefined ? { actorId } : {},
    { initialNumItems: PAGE }
  );
  const chosen = people.find((person) => person._id === actorId);

  const open = (item: ActivityItem) => {
    const target = entryTarget(item);
    if (target?.kind === "task") {
      router.push({ pathname: "/tasks/[taskId]", params: { taskId: target.id } });
    } else if (target?.kind === "feature") {
      router.push({ pathname: "/features/[featureId]", params: { featureId: target.id } });
    } else if (target?.kind === "talk") {
      router.push({ pathname: "/talks/[talkId]", params: { talkId: target.id } });
    }
  };

  return (
    <DetailPage
      title="Activity"
      subtitle={chosen !== undefined ? `Only ${firstName(chosen.name)}` : undefined}
      action={
        <PopupMenu
          trigger={(show) => (
            <RoundButton symbol={symbols.filter} label="Whose activity" onPress={show} />
          )}
        >
          {(close) => {
            const choose = (id: Id<"users"> | undefined) => {
              setActorId(id);
              close();
            };
            return (
              <>
                <MenuRow
                  label="Everyone"
                  isChosen={actorId === undefined}
                  onPress={() => choose(undefined)}
                />
                {people.map((person) => (
                  <MenuRow
                    key={person._id}
                    label={person.name}
                    leading={<Avatar size={28} name={person.name} />}
                    isChosen={actorId === person._id}
                    onPress={() => choose(person._id)}
                  />
                ))}
              </>
            );
          }}
        </PopupMenu>
      }
    >
      {status === "LoadingFirstPage" ? (
        <PageLoading />
      ) : results.length === 0 ? (
        <EmptyState
          fillsPage
          art="activity"
          title={chosen === undefined ? "Nothing yet" : `Nothing from ${firstName(chosen.name)}`}
          text="Every change the team makes shows here, newest first."
        />
      ) : (
        <View>
          {results.map((item, i) => (
            <ActivityRow
              key={item._id}
              item={item}
              inTask={false}
              isFirst={i === 0}
              now={now}
              onPress={entryTarget(item) !== null ? () => open(item) : undefined}
            />
          ))}
          <View style={{ paddingTop: 14 }}>
            {status === "CanLoadMore" ? (
              <PillButton label="Show older" variant="secondary" onPress={() => loadMore(PAGE)} />
            ) : status === "LoadingMore" ? (
              <ActivityIndicator color={c.text} />
            ) : null}
          </View>
        </View>
      )}
    </DetailPage>
  );
}
