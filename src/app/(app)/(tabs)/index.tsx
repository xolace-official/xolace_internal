import { useQuery } from "convex/react";
import { useIsFocused, useRouter, useScrollToTop } from "expo-router";
import { useRef, useState, type JSX } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Extrapolation,
  FadeIn,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";

import { filterGroups, NO_FILTER } from "@/components/board/board-filter";
import type { BoardListView } from "@/components/board/board-lists";
import { AttentionRow, FeatureRow, waitingInWords } from "@/components/board/board-parts";
import { computeBoardStats, plural } from "@/components/board/board-stats";
import { MAX_BOARD_WIDTH } from "@/components/board/board-theme";
import { FilterMenu } from "@/components/board/filter-menu";
import { taskLines } from "@/components/board/task-lines";
import { WeekStrip } from "@/components/board/week-strip";
import { EmptyState } from "@/components/ui/empty-state";
import { LineList } from "@/components/ui/line-list";
import { MenuRow, PopupMenu } from "@/components/ui/popup-menu";
import { PullToRefresh } from "@/components/ui/pull-to-refresh";
import { ListSkeleton } from "@/components/ui/skeleton";
import { SeeAll } from "@/components/ui/see-all";
import { StatusBar } from "@/components/ui/status-bar";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { tick } from "@/lib/haptics";
import { useCan } from "@/lib/use-can";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

/** Features shown before "See all". */
const FEATURES_SHOWN = 4;
/** The blue bar that stays while the page scrolls under it. */
const BAR_HEIGHT = 62;

/**
 * The Board: the week ahead and who has work due each day, what needs attention (only what there
 * is), then the features, soonest deadline first. A few at a time: "See all" opens the rest.
 * Filtering the features lists their matching tasks instead. The blue bar and its + stay put:
 * "5 tasks due" docks into it as the page scrolls, like every tab's title (ui/page.tsx).
 */
export default function BoardScreen(): JSX.Element {
  const user = useSignedInUser();
  const canMake = useCan("work", "do");
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const c = usePageColors();
  const now = useNow();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, MAX_BOARD_WIDTH);

  // Tapping the open tab again goes back to the top.
  const scroller = useRef<Animated.ScrollView>(null);
  useScrollToTop(scroller);
  const reduceMotion = useReducedMotion();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });
  // 0 while the big words show, 1 once they've gone under the bar: they leave before the small ones
  // arrive, so the two are never on top of each other.
  const docked = useDerivedValue(() =>
    interpolate(scrollY.get(), [28, 48], [0, 1], Extrapolation.CLAMP)
  );
  const bigTitle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [6, 26], [1, 0], Extrapolation.CLAMP),
  }));
  const bar = useAnimatedStyle(() => ({ opacity: docked.get() }));
  const barTitle = useAnimatedStyle(() => ({
    transform: [{ translateY: reduceMotion ? 0 : (1 - docked.get()) * 8 }],
  }));

  const [allFeatures, setAllFeatures] = useState(false);
  const [filter, setFilter] = useState(NO_FILTER);

  const isFiltered = filter.ownerId !== null || filter.status !== null;
  // The week and what needs attention always show the whole team; the list follows the filter.
  const board = useQuery(api.tasks.board, {});
  const waiting = useQuery(api.tasks.waitingCount);
  const users = useQuery(api.users.list);
  const features = useQuery(api.features.list);

  const openTask = (taskId: string) =>
    router.push({ pathname: "/tasks/[taskId]", params: { taskId } });
  const openFeature = (id: string) =>
    router.push({ pathname: "/features/[featureId]", params: { featureId: id } });
  const openList = (view: BoardListView) =>
    router.push({ pathname: "/board/[view]", params: { view } });

  const stats = board === undefined ? null : computeBoardStats(board, now, user._id);
  const waitingTotal =
    waiting === undefined ? 0 : waiting.proposals + waiting.extensions + waiting.reviews;
  const groups = [...(board ?? [])].sort((a, b) => a.feature.deadline - b.feature.deadline);
  const shownGroups = allFeatures ? groups : groups.slice(0, FEATURES_SHOWN);

  const mine = (board ?? [])
    .flatMap((group) => group.tasks)
    .filter((task) => task.ownerId === user._id && task.status !== "verified")
    .sort((a, b) => (a.deadline ?? Infinity) - (b.deadline ?? Infinity));
  const attention =
    stats === null || waiting === undefined
      ? []
      : [
          {
            key: "overdue",
            symbol: symbols.lateLine,
            title: "Overdue",
            detail: stats.overdue.map((task) => task.title).join(", "),
            count: stats.overdue.length,
            onPress: () => openList("overdue"),
          },
          {
            key: "waiting",
            symbol: symbols.waitingLine,
            title: "Waiting for a decision",
            detail: waitingInWords(waiting),
            count: waitingTotal,
            onPress: () => openList("waiting"),
          },
          {
            key: "mine",
            symbol: symbols.myTasks,
            title: "My tasks",
            detail: mine.map((task) => task.title).join(", "),
            count: mine.length,
            onPress: () => router.push("/my-tasks"),
          },
        ].filter((row) => row.count > 0);

  const due =
    stats === null
      ? "Board"
      : stats.dueSoon.length === 0
        ? "Nothing due"
        : `${plural(stats.dueSoon.length, "task")} due`;

  // Whoever makes tasks chooses what to add; the rest can only suggest one.
  const addButton = (onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={canMake ? "New task or feature" : "Suggest a task"}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.onPrimary,
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      <Sym symbol={symbols.add} size={20} color={c.primary} weight="bold" />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      {/* Blue behind the status bar and above the page when it's pulled down. */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "40%",
          backgroundColor: c.primary,
        }}
      />
      {isFocused ? <StatusBar style="light" /> : null}
      <Animated.ScrollView
        ref={scroller}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={<PullToRefresh color={c.onPrimary} />}
        style={{ marginTop: insets.top }}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View style={{ alignItems: "center", backgroundColor: c.primary, paddingBottom: 48 }}>
          <View style={{ width, paddingHorizontal: 20, paddingTop: 12, gap: 20 }}>
            <Animated.View style={[{ paddingRight: 56 }, bigTitle]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${due} in the next 7 days`}
                accessibilityHint="Opens the whole week"
                onPress={() => openList("due-this-week")}
                className="active:opacity-70"
              >
                <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.onPrimaryMuted }}>
                  Next 7 days
                </Text>
                <Text
                  accessibilityRole="header"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    fontFamily: fonts.extraBold,
                    fontSize: 30,
                    lineHeight: 38,
                    letterSpacing: -1,
                    color: c.onPrimary,
                  }}
                >
                  {due}
                </Text>
              </Pressable>
            </Animated.View>
            <WeekStrip
              tasks={stats?.dueSoon ?? []}
              now={now}
              onPick={(date) => router.push({ pathname: "/board/[view]", params: { view: date } })}
            />
          </View>
        </View>
        <View
          style={{
            flexGrow: 1,
            alignItems: "center",
            marginTop: -28,
            paddingTop: 14,
            paddingBottom: 32,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderCurve: "continuous",
            backgroundColor: c.page,
          }}
        >
          <View style={{ width, paddingHorizontal: 20, gap: 22 }}>
            {stats === null || waiting === undefined ? (
              <ListSkeleton rows={6} />
            ) : (
              <Animated.View entering={FadeIn.duration(220)} style={{ gap: 22 }}>
                {attention.length > 0 ? (
                  <View>
                    {attention.map(({ key, ...row }, i) => (
                      <AttentionRow
                        key={key}
                        {...row}
                        isLate={key === "overdue"}
                        isFirst={i === 0}
                      />
                    ))}
                  </View>
                ) : null}

                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <Text
                      accessibilityRole="header"
                      style={{
                        flex: 1,
                        fontFamily: fonts.bold,
                        fontSize: 20,
                        letterSpacing: -0.4,
                        color: c.text,
                      }}
                    >
                      Features
                    </Text>
                    <FilterMenu
                      filter={filter}
                      onChange={setFilter}
                      people={users ?? []}
                      shipped={(features ?? []).filter((f) => f.status === "shipped")}
                      onOpenFeature={openFeature}
                    />
                  </View>
                  {isFiltered ? (
                    <LineList
                      key={`${filter.ownerId}-${filter.status}`}
                      lines={taskLines(filterGroups(groups, filter), now, openTask)}
                      empty="Nothing matches this filter."
                    />
                  ) : groups.length > 0 ? (
                    <View>
                      {shownGroups.map((group, i) => (
                        <FeatureRow
                          key={group.feature._id}
                          group={group}
                          now={now}
                          isFirst={i === 0}
                          onPress={() => openFeature(group.feature._id)}
                        />
                      ))}
                      {groups.length > FEATURES_SHOWN ? (
                        <SeeAll
                          count={groups.length}
                          isOpen={allFeatures}
                          onPress={() => setAllFeatures((all) => !all)}
                        />
                      ) : null}
                    </View>
                  ) : (
                    <EmptyState
                      art="features"
                      title="Nothing planned yet"
                      text={
                        canMake
                          ? "A feature is something you're building. Its tasks go inside it."
                          : "What the team is building shows here once someone adds it."
                      }
                      action={
                        canMake
                          ? { label: "New feature", onPress: () => router.push("/features/new") }
                          : undefined
                      }
                    />
                  )}
                </View>
              </Animated.View>
            )}
          </View>
        </View>
      </Animated.ScrollView>

      <View
        style={{
          position: "absolute",
          top: insets.top,
          left: 0,
          right: 0,
          alignItems: "center",
          pointerEvents: "box-none",
        }}
      >
        <Animated.View
          style={[
            {
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: BAR_HEIGHT,
              backgroundColor: c.primary,
              pointerEvents: "none",
            },
            bar,
          ]}
        />
        <View
          style={{
            width,
            height: BAR_HEIGHT,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 20,
            pointerEvents: "box-none",
          }}
        >
          <Animated.View
            // The big words are the ones a screen reader reads.
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[{ flex: 1, pointerEvents: "none" }, bar]}
          >
            <Animated.View style={barTitle}>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={{
                  fontFamily: fonts.bold,
                  fontSize: 21,
                  letterSpacing: -0.4,
                  color: c.onPrimary,
                }}
              >
                {due}
              </Text>
            </Animated.View>
          </Animated.View>
          {canMake ? (
            <PopupMenu width={210} trigger={(open) => addButton(open)}>
              {(close) => (
                <>
                  <MenuRow
                    label="New task"
                    symbol={symbols.myTasks}
                    onPress={() => close(() => router.push("/tasks/new"))}
                  />
                  <MenuRow
                    label="New feature"
                    symbol={symbols.tabBoard}
                    onPress={() => close(() => router.push("/features/new"))}
                  />
                </>
              )}
            </PopupMenu>
          ) : (
            addButton(() => {
              tick();
              router.push("/tasks/new");
            })
          )}
        </View>
      </View>
    </View>
  );
}
