import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams } from "expo-router";
import type { JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import { PROFILE_LIMITS } from "@convex/lib/constants";

import { timeShort } from "@/components/activity/describe";
import { Reactions } from "@/components/feedback/reactions";
import {
  listNames,
  nameOf,
  othersIn,
  shortNameOf,
  SomeonePicture,
  type Someone,
} from "@/components/feedback/someone";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { MessageBox } from "@/components/ui/message-box";
import { Section } from "@/components/ui/section";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { useNow } from "@/lib/use-now";

/**
 * One piece of feedback, and what was written back: a question about it, the answer, what became of
 * it. It's between the people in it: all of them can write back and react.
 */
export default function FeedbackItemScreen(): JSX.Element {
  const { feedbackId } = useLocalSearchParams<{ feedbackId: string }>();
  const data = useQuery(api.feedback.get, { feedbackId });
  const reply = useMutation(api.feedback.reply);
  const toast = useToast();
  const now = useNow();
  const c = usePageColors();

  if (data === undefined) {
    return (
      <DetailPage title="Feedback">
        <PageLoading />
      </DetailPage>
    );
  }
  if (data === null) {
    return (
      <DetailPage title="">
        <PageNotFound message="This feedback isn't there, or it isn't for you." />
      </DetailPage>
    );
  }
  const { feedback, replies } = data;
  const { from } = feedback;
  const isProblem = feedback.kind === "problem";
  const names = othersIn(feedback).map(shortNameOf);
  const isGroup = names.length > 1;

  return (
    <DetailPage
      title={isProblem ? "Problem" : "Suggestion"}
      subtitle={`Only ${listNames(["you", ...names])} can read this.`}
    >
      <View style={{ gap: 26 }}>
        <Message
          isFirst
          from={from}
          when={timeShort(feedback._creationTime, now)}
          text={feedback.text}
          // What helps whoever looks into it.
          detail={isProblem ? `${feedback.phone}, version ${feedback.version}` : undefined}
        />
        <Reactions feedback={feedback} />
        <Section title="Replies" aside={replies.length > 0 ? String(replies.length) : undefined}>
          {replies.length > 0 ? (
            <View>
              {replies.map((item, i) => (
                <Message
                  key={item._id}
                  isFirst={i === 0}
                  from={item.from}
                  when={timeShort(item._creationTime, now)}
                  text={item.text}
                />
              ))}
            </View>
          ) : (
            <Text
              style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: c.muted }}
            >
              {from.isYou
                ? `When ${isGroup ? "someone" : names[0]} replies, it shows here. You can add something you forgot.`
                : "Not clear? Ask about it here."}
            </Text>
          )}
          <MessageBox
            label={isGroup ? "Write back to everyone" : `Write back to ${names[0]}`}
            sendLabel="Send reply"
            maxLength={PROFILE_LIMITS.problem}
            onSend={async (text) => {
              await reply({ feedbackId: feedback._id, text });
              toast("Reply sent");
            }}
          />
        </Section>
      </View>
    </DetailPage>
  );
}

function Message({
  from,
  when,
  text,
  detail,
  isFirst,
}: {
  from: Someone;
  when: string;
  text: string;
  detail?: string;
  isFirst: boolean;
}): JSX.Element {
  const c = usePageColors();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 14,
        paddingVertical: isFirst ? 0 : 14,
        paddingBottom: 14,
      }}
    >
      <SomeonePicture size={42} who={from} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 16, color: c.text }}>
            {nameOf(from)}
          </Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>{when}</Text>
        </View>
        <Text
          selectable
          style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 23, color: c.text }}
        >
          {text}
        </Text>
        {detail !== undefined ? (
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>{detail}</Text>
        ) : null}
      </View>
    </View>
  );
}
