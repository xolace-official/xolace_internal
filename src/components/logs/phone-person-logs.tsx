import { useQueries } from "convex/react";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState, type JSX } from "react";
import { ActivityIndicator, Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import { addDays, isWeekendDate } from "@convex/lib/dates";

import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { ListRow } from "@/components/ui/list-row";
import { PillButton } from "@/components/ui/pill-button";
import { Section } from "@/components/ui/section";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useSignedInUser } from "@/lib/use-current-user";

import { dayName, dayParts, excerpt, plainDay, spokenDay, useToday, weekDates } from "./log-days";
import { LogSheet, type LogNext } from "./log-sheet";
import {
  entriesOf,
  historyWindow,
  summaryLine,
  useHistoryWindow,
  type HistoryEntry,
  type PersonRange,
} from "./use-history";

/** Every window from the second one on: loaded together, so a week never splits in two. */
function useOlderWindows(
  userId: string,
  today: string,
  windows: number
): (PersonRange | undefined)[] {
  const queries = useMemo(
    () =>
      Object.fromEntries(
        Array.from({ length: windows - 1 }, (_, i) => [
          String(i + 1),
          { query: api.dailyLogs.range, args: { userId, ...historyWindow(today, i + 1) } },
        ])
      ),
    [userId, today, windows]
  );
  const results = useQueries(queries);
  return Array.from({ length: windows - 1 }, (_, i) => {
    const result = results[String(i + 1)] as PersonRange | Error | null | undefined;
    if (result instanceof Error) throw result;
    return result ?? undefined;
  });
}

/**
 * One person's logs, newest first and week by week, like the rows on the Logs tab: the day, what
 * they did, and Missed or Stuck in red. A row opens the whole log.
 */
export function PhonePersonLogs({ userId }: { userId: string }): JSX.Element {
  const me = useSignedInUser();
  const router = useRouter();
  const c = usePageColors();
  const { now, today } = useToday();
  const [windows, setWindows] = useState(1);
  const [openDate, setOpenDate] = useState<string | null>(null);
  // Where to go once the open card has closed.
  const next = useRef<LogNext | null>(null);
  const first = useHistoryWindow(userId, today, 0);
  const older = useOlderWindows(userId, today, windows);

  if (first === undefined) {
    return (
      <DetailPage>
        <PageLoading shape="detail" />
      </DetailPage>
    );
  }
  if (first === null) {
    return (
      <DetailPage>
        <PageNotFound message="This person doesn't exist." />
      </DetailPage>
    );
  }

  const isMe = first.user._id === me._id;
  const entries = [first, ...older].flatMap((range) => (range ? entriesOf(range) : []));
  const isLoadingMore = older.some((range) => range === undefined);
  const hasMore = historyWindow(today, windows - 1).from > first.joined;

  const thisMonday = weekDates(today)[0];
  const weeks = new Map<string, HistoryEntry[]>();
  for (const entry of entries) {
    const monday = weekDates(entry.date)[0];
    weeks.set(monday, [...(weeks.get(monday) ?? []), entry]);
  }
  const weekName = (monday: string) =>
    monday === thisMonday
      ? "This week"
      : monday === addDays(thisMonday, -7)
        ? "Last week"
        : `Week of ${plainDay(monday, now).replace(/^Mon /, "")}`;
  const opened = entries.find((entry) => entry.date === openDate);

  return (
    <DetailPage
      title={isMe ? "Your logs" : first.user.name}
      subtitle={isMe ? summaryLine(first) : [first.user.title, summaryLine(first)].join(". ")}
    >
      <View style={{ gap: 26 }}>
        {[...weeks].map(([monday, days]) => (
          <Section key={monday} title={weekName(monday)}>
            <View>
              {days.map((entry, i) => (
                <DayRow
                  key={entry.date}
                  entry={entry}
                  isFirst={i === 0}
                  onPress={entry.log ? () => setOpenDate(entry.date) : undefined}
                />
              ))}
            </View>
          </Section>
        ))}
        {isLoadingMore ? (
          <ActivityIndicator color={c.text} />
        ) : hasMore ? (
          <PillButton
            label="Show earlier"
            variant="secondary"
            onPress={() => setWindows((n) => n + 1)}
          />
        ) : (
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
            {isMe ? "You" : first.user.name.split(" ")[0]} joined Cadence on{" "}
            {plainDay(first.joined, now)}.
          </Text>
        )}
      </View>
      {opened?.log ? (
        <LogSheet
          user={first.user}
          log={opened.log}
          day={dayName(opened.date, today, now)}
          isYou={isMe}
          canEdit={isMe && opened.date === today}
          isOnTheirPage
          opensTasks={!me.isSuperAdmin}
          onNext={(to) => {
            next.current = to;
          }}
          onClose={() => {
            const to = next.current;
            next.current = null;
            setOpenDate(null);
            if (to?.to === "task") {
              router.push({ pathname: "/tasks/[taskId]", params: { taskId: to.taskId } });
              // A form is a card of its own: let this one leave the screen first.
            } else if (to?.to === "edit") setTimeout(() => router.push("/logs/write"), 60);
          }}
        />
      ) : null}
    </DetailPage>
  );
}

/** One day: its date where a picture would be, the first words, and how it went when it wasn't fine. */
function DayRow({
  entry: { date, log },
  isFirst,
  onPress,
}: {
  entry: HistoryEntry;
  isFirst: boolean;
  onPress?: () => void;
}): JSX.Element {
  const c = usePageColors();
  const { day, short } = dayParts(date);
  const words = log ? excerpt(log.done) : "No log that day";
  const aside = !log ? "Missed" : log.blockers ? "Stuck" : undefined;
  return (
    <ListRow
      leading={
        <View style={{ alignItems: "center" }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted }}>{short}</Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, color: c.text }}>
            {day}
          </Text>
        </View>
      }
      leadingWidth={46}
      accessibilityLabel={[spokenDay(date), words, aside].filter(Boolean).join(", ")}
      accessibilityHint={onPress === undefined ? undefined : "Opens the whole log"}
      isFirst={isFirst}
      onPress={onPress}
    >
      <Text
        numberOfLines={2}
        style={{
          flex: 1,
          fontFamily: fonts.medium,
          fontSize: 16,
          lineHeight: 22,
          color: log && !isWeekendDate(date) ? c.text : c.muted,
        }}
      >
        {words}
      </Text>
      {aside !== undefined ? (
        <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.danger }}>{aside}</Text>
      ) : null}
    </ListRow>
  );
}
