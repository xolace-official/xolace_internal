import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";

import { ChatList } from "@/components/chat/chat-list";
import { Screen } from "@/components/screen";
import { pointLine, talkLine } from "@/components/talks/point-lines";
import { useOpenPoint } from "@/components/talks/use-open-point";
import { EmptyState } from "@/components/ui/empty-state";
import { LineList } from "@/components/ui/line-list";
import { PillButton } from "@/components/ui/pill-button";
import { MenuRow, PopupMenu } from "@/components/ui/popup-menu";
import { RoundButton } from "@/components/ui/round-button";
import { Section } from "@/components/ui/section";
import { ListSkeleton } from "@/components/ui/skeleton";
import { symbols } from "@/components/ui/sym";
import { useCan } from "@/lib/use-can";
import { useNow } from "@/lib/use-now";

const PARTS = [
  { value: "chats", label: "Chats", symbol: symbols.tabTalks },
  { value: "notes", label: "Meeting notes", symbol: symbols.notes },
] as const;
type Part = (typeof PARTS)[number]["value"];

/**
 * Talks, in two parts, which the menu at the top left switches between. **Chats:** the team's own chat and its groups. **Meeting notes:** what the
 * team talked about and hasn't finished, oldest first, to bring up next time; then the talks
 * themselves, newest first. A point leaves the list once its task is checked, the team decides, or
 * it's dropped with a reason.
 */
export default function TalksScreen(): JSX.Element {
  const [part, setPart] = useState<Part>("chats");
  const home = useQuery(api.talks.home);
  const router = useRouter();
  const canMakeGroup = useCan("people", "manage");
  const write = () => router.push("/talks/new");
  const isEmpty = part === "notes" && home?.talks.length === 0;
  return (
    <Screen
      // Each part starts at its own top.
      key={part}
      title={part === "chats" ? "Chats" : "Meeting notes"}
      menu={
        <PopupMenu
          width={230}
          trigger={(show) => (
            <RoundButton symbol={symbols.more} label="Chats or meeting notes" onPress={show} />
          )}
        >
          {(shut) =>
            PARTS.map(({ value, label, symbol }) => (
              <MenuRow
                key={value}
                label={label}
                symbol={symbol}
                isChosen={value === part}
                onPress={() => shut(() => setPart(value))}
              />
            ))
          }
        </PopupMenu>
      }
      isEmpty={isEmpty}
      footer={isEmpty ? <PillButton label="Write down a talk" onPress={write} /> : undefined}
      action={
        part === "notes" ? (
          isEmpty ? undefined : (
            <RoundButton symbol={symbols.add} label="New talk" onPress={write} />
          )
        ) : canMakeGroup ? (
          <RoundButton
            symbol={symbols.add}
            label="New group"
            onPress={() => router.push("/chats/new")}
          />
        ) : undefined
      }
    >
      {part === "chats" ? <ChatList /> : <MeetingNotes home={home} />}
    </Screen>
  );
}

function MeetingNotes({
  home,
}: {
  home: FunctionReturnType<typeof api.talks.home> | undefined;
}): JSX.Element {
  const router = useRouter();
  const now = useNow();
  const { open, sheet } = useOpenPoint();
  if (home === undefined) return <ListSkeleton rows={6} />;
  if (home.talks.length === 0) {
    return (
      <EmptyState
        fillsPage
        art="talks"
        title="No meeting notes yet"
        text="After a meeting or a chat, write down what you talked about. Each thing stays here until it's done."
      />
    );
  }
  return (
    <View style={{ gap: 24 }}>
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
    </View>
  );
}
