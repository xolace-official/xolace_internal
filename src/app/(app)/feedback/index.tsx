import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { api } from "@convex/_generated/api";

import { timeShort } from "@/components/activity/describe";
import { useLastLooked } from "@/components/activity/use-activity-seen";
import { plural } from "@/components/board/board-stats";
import { FeedbackSheet } from "@/components/feedback/feedback-sheet";
import {
  nameOf,
  shortListOf,
  SomeonePicture,
  type FeedbackItem,
} from "@/components/feedback/someone";
import { Avatar } from "@/components/people/avatar";
import { NewDot } from "@/components/ui/bell-button";
import { DetailPage, PageLoading } from "@/components/ui/detail-page";
import { EmptyState } from "@/components/ui/empty-state";
import { PillButton } from "@/components/ui/pill-button";
import { symbols } from "@/components/ui/sym";
import { Tabs } from "@/components/ui/tabs";
import { fonts, usePageColors } from "@/components/ui/theme";
import { REACTION_LABELS } from "@/constants/labels";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

const PAGE = 20;
type Box = "received" | "sent";

const EMPTY = {
  received: {
    title: "Nothing for you yet",
    text: "Feedback someone sends you shows here. Only the people it was sent to can read it.",
  },
  sent: {
    title: "Say what you think",
    text: "Tell someone on your team, or the people behind Cadence, what isn't working or could be better.",
  },
  cadence: {
    title: "No feedback yet",
    text: "What people say about Cadence itself shows here.",
  },
} as const;

/**
 * Profile → Feedback: what was sent to you and what you sent, like a list of messages, the last
 * one written in first, with a red dot on what came or was answered since you last looked. For whoever runs
 * Cadence it's what people on every team said about the app.
 */
export default function FeedbackScreen(): JSX.Element {
  const since = useLastLooked(
    useQuery(api.feedback.seen)?.seenAt,
    useMutation(api.feedback.markSeen)
  );
  const me = useSignedInUser();
  const [box, setBox] = useState<Box>("received");
  const [isWriting, setIsWriting] = useState(false);
  const router = useRouter();
  const now = useNow();
  const c = usePageColors();
  const { results, status, loadMore } = usePaginatedQuery(
    api.feedback.list,
    { box },
    { initialNumItems: PAGE }
  );
  const isLoading = status === "LoadingFirstPage" || since === undefined;

  return (
    <DetailPage
      title="Feedback"
      isEmpty={!isLoading && results.length === 0}
      footer={
        me.isSuperAdmin ? undefined : (
          <PillButton label="Give feedback" onPress={() => setIsWriting(true)} />
        )
      }
    >
      <View style={{ gap: 10 }}>
        {me.isSuperAdmin ? null : (
          <Tabs
            options={[
              { value: "received", label: "For you" },
              { value: "sent", label: "Sent" },
            ]}
            value={box}
            onChange={setBox}
          />
        )}
        {isLoading ? (
          <PageLoading />
        ) : results.length === 0 ? (
          <EmptyState
            key={box}
            fillsPage
            art="feedback"
            {...EMPTY[me.isSuperAdmin ? "cadence" : box]}
          />
        ) : (
          <View>
            {results.map((item, i) => (
              <Row
                key={item._id}
                item={item}
                isFirst={i === 0}
                isNew={item.lastAt > since && item.lastBy !== me._id}
                now={now}
                onPress={() =>
                  router.push({
                    pathname: "/feedback/[feedbackId]",
                    params: { feedbackId: item._id },
                  })
                }
              />
            ))}
            {status === "CanLoadMore" ? (
              <PillButton label="Show older" variant="secondary" onPress={() => loadMore(PAGE)} />
            ) : status === "LoadingMore" ? (
              <ActivityIndicator color={c.text} />
            ) : null}
          </View>
        )}
      </View>
      {isWriting ? (
        <FeedbackSheet onSent={() => setBox("sent")} onClose={() => setIsWriting(false)} />
      ) : null}
    </DetailPage>
  );
}

/** Who it's from or for, what was said, and what came of it so far. */
function Row({
  item,
  isFirst,
  isNew,
  now,
  onPress,
}: {
  item: FeedbackItem;
  isFirst: boolean;
  isNew: boolean;
  now: number;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  const { from, to } = item;
  const name = from.isYou ? `To ${shortListOf(to)}` : nameOf(from);
  const when = timeShort(item.lastAt, now);
  const about = [
    item.kind === "problem" ? "Problem" : "Suggestion",
    item.team,
    // Sent to you together with others: they read it too.
    !from.isYou && to.length > 1 ? `to you and ${plural(to.length - 1, "other")}` : null,
    item.replies === 0 ? null : plural(item.replies, "reply", "replies"),
  ]
    .filter((part) => part !== null)
    .join(", ");
  const reactions = [
    ...new Set((item.reactions ?? []).map((reaction) => REACTION_LABELS[reaction.as].emoji)),
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isNew ? "New. " : ""}${name}, ${when}. ${item.text}. ${about}`}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", gap: 14, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ paddingTop: 14 }}>
        {from.isYou && to.length > 1 ? (
          <Avatar size={46} symbol={symbols.people} />
        ) : (
          <SomeonePicture size={46} who={from.isYou ? to[0] : from} />
        )}
        {isNew ? <NewDot style={{ top: 14, right: 0 }} /> : null}
      </View>
      <View
        style={{
          flex: 1,
          gap: 3,
          paddingVertical: 14,
          borderTopWidth: isFirst ? 0 : 1,
          borderTopColor: c.hairline,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontFamily: isNew ? fonts.bold : fonts.semibold,
              fontSize: 17,
              color: c.text,
            }}
          >
            {name}
          </Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>{when}</Text>
        </View>
        <Text
          numberOfLines={2}
          style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: c.text }}
        >
          {item.text}
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Text
            numberOfLines={1}
            style={{ flex: 1, fontFamily: fonts.medium, fontSize: 14, color: c.muted }}
          >
            {about}
          </Text>
          {reactions.length > 0 ? (
            <Text style={{ fontSize: 14 }}>{reactions.join(" ")}</Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
