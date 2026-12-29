import type { JSX } from "react";
import { Text, View } from "react-native";

import { formatDeadline } from "@convex/lib/dates";

import { ListRow, RowIcon } from "@/components/ui/list-row";
import { PeopleStack } from "@/components/ui/people-stack";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Sym, symbols, type SymbolSpec } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import { featureProgress, plural, type BoardGroup } from "./board-stats";

/** The people with work on a feature. */
function Owners({ tasks }: { tasks: BoardGroup["tasks"] }): JSX.Element {
  const people = new Map<string, string>();
  for (const task of tasks) if (task.owner) people.set(task.owner._id, task.owner.name);
  return <PeopleStack size={30} people={[...people].map(([id, name]) => ({ id, name }))} />;
}

/** One feature in the list: its progress ring, name, date and people. */
export function FeatureRow({
  group,
  now,
  isFirst,
  onPress,
}: {
  group: BoardGroup;
  now: number;
  isFirst: boolean;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  const { feature, tasks } = group;
  const progress = featureProgress(tasks);
  const late = feature.status !== "shipped" && feature.deadline < now;
  const when = `${late ? "Overdue, " : ""}${formatDeadline(feature.deadline, now)}`;
  const done =
    progress.total === 0 ? "no tasks yet" : `${progress.verified} of ${progress.total} done`;
  return (
    <ListRow
      leading={<ProgressRing percent={progress.percent} color={c.text} />}
      leadingWidth={46}
      accessibilityLabel={`${feature.title}, ${when}, ${done}, ${progress.percent} percent.`}
      isFirst={isFirst}
      onPress={onPress}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          numberOfLines={1}
          style={{ fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: c.text }}
        >
          {feature.title}
        </Text>
        <Text
          numberOfLines={1}
          style={{ fontFamily: fonts.medium, fontSize: 14, color: late ? c.danger : c.muted }}
        >
          {when}, {done}
        </Text>
      </View>
      <Owners tasks={tasks} />
    </ListRow>
  );
}

/** Something that needs attention (overdue, waiting, your tasks), opening the list behind it. */
export function AttentionRow({
  symbol,
  title,
  detail,
  count,
  isLate = false,
  isFirst,
  onPress,
}: {
  symbol: SymbolSpec;
  title: string;
  detail: string;
  count: number;
  isLate?: boolean;
  isFirst: boolean;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  return (
    <ListRow
      leading={<RowIcon symbol={symbol} />}
      leadingWidth={28}
      accessibilityLabel={`${title}: ${count}. ${detail}. Opens the list.`}
      isFirst={isFirst}
      onPress={onPress}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: c.text }}>
          {title}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
          {detail}
        </Text>
      </View>
      <Text
        maxFontSizeMultiplier={1.2}
        style={{ fontFamily: fonts.extraBold, fontSize: 18, color: isLate ? c.danger : c.text }}
      >
        {count}
      </Text>
      <Sym symbol={symbols.forward} size={13} color={c.muted} weight="semibold" />
    </ListRow>
  );
}

/** The Board's shape while it loads, so nothing jumps when the work arrives. */
/** "2 ideas, 1 review": only the kinds that are waiting. */
export function waitingInWords(waiting: {
  proposals: number;
  extensions: number;
  reviews: number;
}): string {
  const kinds: [number, string][] = [
    [waiting.reviews, "review"],
    [waiting.extensions, "time request"],
    [waiting.proposals, "idea"],
  ];
  return kinds
    .filter(([count]) => count > 0)
    .map(([count, word]) => plural(count, word))
    .join(", ");
}
