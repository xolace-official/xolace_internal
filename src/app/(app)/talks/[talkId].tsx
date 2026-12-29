import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams } from "expo-router";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import { isPointDone } from "@convex/lib/validators";

import { firstName } from "@/components/board/task-lines";
import { pointLine, talkDay } from "@/components/talks/point-lines";
import { useOpenPoint } from "@/components/talks/use-open-point";
import { WritePointSheet } from "@/components/talks/write-point-sheet";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { LineList } from "@/components/ui/line-list";
import { RoundButton } from "@/components/ui/round-button";
import { Section } from "@/components/ui/section";
import { symbols } from "@/components/ui/sym";
import { useToast } from "@/components/ui/toast";
import { useNow } from "@/lib/use-now";

/** One talk: what isn't done yet, then what is. + adds something you forgot to write down. */
export default function TalkScreen(): JSX.Element {
  const { talkId } = useLocalSearchParams<{ talkId: string }>();
  const data = useQuery(api.talks.get, { talkId });
  const addPoint = useMutation(api.talks.addPoint);
  const toast = useToast();
  const now = useNow();
  const { open, sheet } = useOpenPoint();
  const [isAdding, setIsAdding] = useState(false);

  if (data === undefined || data === null) {
    return (
      <DetailPage>
        {data === null ? (
          <PageNotFound message="This talk doesn't exist." />
        ) : (
          <PageLoading shape="detail" />
        )}
      </DetailPage>
    );
  }
  const { talk, author, points } = data;
  const lines = (done: boolean) =>
    points
      .filter((point) => isPointDone(point.status) === done)
      .map((point) => pointLine(point, now, () => open(point)));
  const left = lines(false);
  const done = lines(true);
  return (
    <DetailPage
      title={talk.title}
      subtitle={`${talkDay(talk.date, now)}, written by ${firstName(author?.name)}`}
      action={
        <RoundButton
          symbol={symbols.add}
          label="Add something you talked about"
          onPress={() => setIsAdding(true)}
        />
      }
    >
      <View style={{ gap: 28 }}>
        {left.length > 0 ? (
          <Section title="Not done" aside={String(left.length)}>
            <LineList lines={left} shown={6} empty="" />
          </Section>
        ) : null}
        {done.length > 0 ? (
          <Section title="Done" aside={String(done.length)}>
            <LineList lines={done} shown={4} empty="" />
          </Section>
        ) : null}
      </View>
      {isAdding ? (
        <WritePointSheet
          saveLabel="Add"
          onSave={async (point) => {
            await addPoint({ talkId: talk._id, point });
            toast("Added");
          }}
          onClose={() => setIsAdding(false)}
        />
      ) : null}
      {sheet}
    </DetailPage>
  );
}
