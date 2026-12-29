import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import type { JSX } from "react";
import { Text } from "react-native";

import { api } from "@convex/_generated/api";

import { Screen } from "@/components/screen";
import { pointLine, talkLine } from "@/components/talks/point-lines";
import { useOpenPoint } from "@/components/talks/use-open-point";
import { LineList } from "@/components/ui/line-list";
import { PillButton } from "@/components/ui/pill-button";
import { RoundButton } from "@/components/ui/round-button";
import { Section } from "@/components/ui/section";
import { ListSkeleton } from "@/components/ui/skeleton";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useNow } from "@/lib/use-now";

/**
 * Talks: what the team talked about and hasn't finished, oldest first, to bring up next time;
 * then the talks themselves, newest first. A point leaves the list once its task is checked, the
 * team decides, or it's dropped with a reason.
 */
export default function TalksScreen(): JSX.Element {
  const home = useQuery(api.talks.home);
  const router = useRouter();
  const now = useNow();
  const c = usePageColors();
  const { open, sheet } = useOpenPoint();
  const write = () => router.push("/talks/new");

  if (home === undefined) {
    return (
      <Screen title="Talks">
        <ListSkeleton rows={6} />
      </Screen>
    );
  }
  if (home.talks.length === 0) {
    return (
      <Screen title="Talks">
        <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: c.muted }}>
          After a meeting or a chat, write down what you talked about. Each thing stays here until
          it&apos;s done, so nothing is forgotten.
        </Text>
        <PillButton label="Write down a talk" onPress={write} />
      </Screen>
    );
  }
  return (
    <Screen
      title="Talks"
      action={<RoundButton symbol={symbols.add} label="New talk" onPress={write} />}
    >
      <Section title="Bring up next time">
        <LineList
          lines={home.points.map((point) => pointLine(point, now, () => open(point)))}
          shown={3}
          empty="Everything you talked about is done."
        />
      </Section>
      <Section title="Past talks">
        <LineList
          lines={home.talks.map((talk) =>
            talkLine(talk, now, () =>
              router.push({ pathname: "/talks/[talkId]", params: { talkId: talk._id } })
            )
          )}
          shown={5}
          empty=""
        />
      </Section>
      {sheet}
    </Screen>
  );
}
