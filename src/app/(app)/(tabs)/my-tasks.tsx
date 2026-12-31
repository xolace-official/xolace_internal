import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useRef, useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";

import { Screen } from "@/components/screen";
import { ShipSheet } from "@/components/feature/ship-sheet";
import { AnswerSheet, type AnswerNext } from "@/components/task/answer-sheet";
import { groupByTime, ideaLines } from "@/components/task/my-task-lines";
import { useToCheck, type ToAnswer } from "@/components/task/use-to-check";
import { EmptyState } from "@/components/ui/empty-state";
import { LineList } from "@/components/ui/line-list";
import { PillButton } from "@/components/ui/pill-button";
import { RoundButton } from "@/components/ui/round-button";
import { Section } from "@/components/ui/section";
import { ListSkeleton } from "@/components/ui/skeleton";
import { symbols } from "@/components/ui/sym";
import { Tabs } from "@/components/ui/tabs";
import { useCan } from "@/lib/use-can";
import { useNow } from "@/lib/use-now";

type Part = "mine" | "check" | "ideas";

/**
 * Your work, in three parts: Mine (your tasks by when they're due), To check (everything
 * waiting for your answer, answered in a card over the list; an admin's holds new ideas and
 * features ready to go live too) and Ideas (tasks you've proposed).
 */
export default function MyTasksScreen(): JSX.Element {
  const data = useQuery(api.tasks.mine);
  const canMake = useCan("work", "do");
  const router = useRouter();
  const now = useNow();
  const toCheck = useToCheck(now);
  const [answering, setAnswering] = useState<ToAnswer | null>(null);
  // Where to go once the open card has closed.
  const next = useRef<AnswerNext | null>(null);
  const [part, setPart] = useState<Part>("mine");

  // All of it loaded first, so the counts don't change under your thumb.
  if (data === undefined || toCheck === undefined) {
    return (
      <Screen title="Tasks">
        <ListSkeleton rows={6} />
      </Screen>
    );
  }
  const openTask = (taskId: string) =>
    router.push({ pathname: "/tasks/[taskId]", params: { taskId } });
  const groups = groupByTime(data, now, openTask);
  const checkLines = toCheck.map(({ answer, ...line }) => ({
    ...line,
    onPress: () => setAnswering(answer),
  }));
  const ideas = ideaLines(data, openTask);
  const open = data.owned.filter((task) => task.status !== "verified").length;

  // With nothing to show, the one thing to do about it sits near the thumb.
  const isEmpty = part === "mine" ? groups.length === 0 : part === "ideas" && ideas.length === 0;
  const emptyAction = !isEmpty ? null : canMake ? "New task" : "Suggest a task";

  return (
    <Screen
      title="Tasks"
      action={
        <RoundButton
          symbol={symbols.add}
          // The form creates a task for admins and an idea for members, so say which.
          label={canMake ? "New task" : "Suggest a task"}
          onPress={() => router.push("/tasks/new")}
        />
      }
      isEmpty={isEmpty}
      footer={
        emptyAction === null ? undefined : (
          <PillButton label={emptyAction} onPress={() => router.push("/tasks/new")} />
        )
      }
    >
      <Tabs
        options={[
          { value: "mine", label: "Mine", count: open },
          { value: "check", label: "To check", count: toCheck.length },
          { value: "ideas", label: "Ideas", count: ideas.length },
        ]}
        value={part}
        onChange={setPart}
      />
      {part === "mine" ? (
        groups.length === 0 ? (
          <EmptyState
            fillsPage
            art="tasks"
            title="Nothing for you yet"
            text="When someone gives you a task, it shows here with the day it's due."
          />
        ) : (
          groups.map((group) => (
            <Section key={group.title} title={group.title}>
              <LineList lines={group.lines} shown={3} empty="" />
            </Section>
          ))
        )
      ) : part === "check" && checkLines.length === 0 ? (
        <EmptyState
          fillsPage
          art="check"
          title="All caught up"
          text="Anything that needs your answer shows here."
        />
      ) : part === "ideas" && ideas.length === 0 ? (
        <EmptyState
          fillsPage
          art="ideas"
          title="Got an idea?"
          text="Suggest a task. It stays here until someone answers."
        />
      ) : (
        // Pulled up a little: rows bring their own space.
        <View style={{ marginTop: -12 }}>
          <LineList key={part} lines={part === "check" ? checkLines : ideas} shown={6} empty="" />
        </View>
      )}
      {answering?.kind === "live" ? (
        <ShipSheet
          featureId={answering.featureId}
          title={answering.title}
          onClose={() => setAnswering(null)}
        />
      ) : answering !== null ? (
        <AnswerSheet
          answer={answering}
          onNext={(to) => {
            next.current = to;
          }}
          onClose={() => {
            const to = next.current;
            const { taskId } = answering;
            next.current = null;
            setAnswering(null);
            if (to === "task") openTask(taskId);
            // A form is a card of its own: let this one leave the screen first.
            else if (to === "plan") {
              setTimeout(
                () => router.push({ pathname: "/tasks/[taskId]/edit", params: { taskId } }),
                60
              );
            }
          }}
        />
      ) : null}
    </Screen>
  );
}
