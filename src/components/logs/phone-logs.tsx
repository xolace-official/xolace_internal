import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useRef, useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { addDays, isWeekendDate } from "@convex/lib/dates";

import { timeShort } from "@/components/activity/describe";
import { usePageSize } from "@/components/ui/detail-page";
import { EmptyState } from "@/components/ui/empty-state";
import { LineList, type Line } from "@/components/ui/line-list";
import { Page } from "@/components/ui/page";
import { PillButton } from "@/components/ui/pill-button";
import { Section } from "@/components/ui/section";
import { ListSkeleton } from "@/components/ui/skeleton";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useSignedInUser } from "@/lib/use-current-user";

import { DayStrip } from "./day-strip";
import { dayName, excerpt, markFor, useToday, type DayPerson } from "./log-days";
import { LogSheet, type LogNext } from "./log-sheet";
import { entriesOf, useHistoryWindow, WINDOW_DAYS } from "./use-history";

/**
 * The Logs tab: pick a day (four weeks of them, today first in view), see everyone's log for it.
 * Someone's row opens their whole log in a card. Until you've written today's, asking for it takes
 * your row's place, in the middle of the page; after that, your row opens it, with Edit.
 */
export function PhoneLogs(): JSX.Element {
  const user = useSignedInUser();
  const router = useRouter();
  const c = usePageColors();
  const { content } = usePageSize();
  const { now, today } = useToday();
  // null: today, so the page moves on by itself at midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const [openId, setOpenId] = useState<Id<"users"> | null>(null);
  // Where to go once the open card has closed.
  const next = useRef<LogNext | null>(null);

  const mine = useHistoryWindow(user._id, today, 0);
  const date = picked ?? today;
  const day = useQuery(api.dailyLogs.day, { date });
  const isToday = date === today;
  const isWeekend = isWeekendDate(date);

  const myDays = new Map(mine ? entriesOf(mine).map((entry) => [entry.date, entry]) : []);
  const days = Array.from(
    { length: WINDOW_DAYS },
    (_, i) => addDays(today, i - WINDOW_DAYS + 1) ?? today
  );

  const write = () => router.push("/logs/write");
  const openLogs = (userId: string) =>
    router.push({ pathname: "/logs/[userId]", params: { userId } });

  const toLine = (person: DayPerson): Line => {
    const { user: who, log, missed } = person;
    const isYou = who._id === user._id;
    return {
      key: who._id,
      name: who.name,
      title: isYou ? "You" : who.name,
      detail: log ? excerpt(log.done) : isToday && !isWeekend ? "Not written yet" : "No log",
      aside: missed
        ? "Missed"
        : log?.blockers
          ? "Stuck"
          : log && isToday
            ? timeShort(log._creationTime, now)
            : undefined,
      isLate: missed || Boolean(log?.blockers),
      onPress: () => {
        if (log) setOpenId(who._id);
        else openLogs(who._id);
      },
    };
  };
  // You first, then everyone by name (the server's order).
  const people = [...(day?.people ?? [])].sort(
    (a, b) => Number(b.user._id === user._id) - Number(a.user._id === user._id)
  );
  // Today's still to write: asked for instead of a row saying so.
  const needsMine = isToday && people.some((p) => p.user._id === user._id && !p.log);
  const listed = needsMine ? people.filter((p) => p.user._id !== user._id) : people;
  // Nobody else to list: the page is only the question.
  const isAllThereIs = day !== undefined && needsMine && listed.length === 0;
  const writeLabel = isWeekend ? "Add a line" : "Write today's log";
  const opened = people.find((person) => person.user._id === openId);

  return (
    <Page
      title="Logs"
      isEmpty={isAllThereIs}
      footer={isAllThereIs ? <PillButton label={writeLabel} onPress={write} /> : undefined}
    >
      <View style={{ gap: 26 }}>
        <DayStrip
          days={days}
          marks={days.map((d) => markFor(d, today, myDays.get(d)))}
          picked={date}
          today={today}
          width={content}
          onPick={(d) => setPicked(d === today ? null : d)}
        />
        {day === undefined ? (
          <ListSkeleton />
        ) : (
          <>
            {needsMine ? (
              <EmptyState
                art="logs"
                title={isWeekend ? "It's the weekend" : "You haven't written today"}
                text={
                  isWeekend
                    ? "Logs are optional today. Add a line if you did something."
                    : "A few words on what you did. You can change it until the day ends."
                }
                action={isAllThereIs ? undefined : { label: writeLabel, onPress: write }}
                fillsPage={isAllThereIs}
              />
            ) : null}
            {needsMine && listed.length === 0 ? null : (
              <Section
                title={dayName(date, today, now)}
                aside={
                  people.length === 0
                    ? undefined
                    : `${people.filter((person) => person.log).length} of ${people.length} wrote`
                }
              >
                <LineList
                  key={date}
                  lines={listed.map(toLine)}
                  shown={6}
                  empty="Nobody was on Cadence yet that day."
                />
                {isWeekend && !needsMine && people.length > 0 ? (
                  <Text
                    style={{ marginTop: 8, fontFamily: fonts.medium, fontSize: 14, color: c.muted }}
                  >
                    Weekends are optional.
                  </Text>
                ) : null}
              </Section>
            )}
          </>
        )}
      </View>
      {opened?.log ? (
        <LogSheet
          user={opened.user}
          log={opened.log}
          day={dayName(date, today, now)}
          isYou={opened.user._id === user._id}
          canEdit={opened.user._id === user._id && isToday}
          onNext={(to) => {
            next.current = to;
          }}
          onClose={() => {
            const to = next.current;
            next.current = null;
            setOpenId(null);
            if (to?.to === "task") {
              router.push({ pathname: "/tasks/[taskId]", params: { taskId: to.taskId } });
            } else if (to?.to === "person") openLogs(opened.user._id);
            // A form is a card of its own: let this one leave the screen first.
            else if (to?.to === "edit") setTimeout(write, 60);
          }}
        />
      ) : null}
    </Page>
  );
}
