import { useQuery } from "convex/react";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";

import { goneLines, inviteLine, teamLines } from "@/components/people/people-lines";
import { usePeoplePage } from "@/components/people/use-people-page";
import { DetailPage, PageLoading } from "@/components/ui/detail-page";
import { LineList } from "@/components/ui/line-list";
import { ListRow } from "@/components/ui/list-row";
import { RoundButton } from "@/components/ui/round-button";
import { Section } from "@/components/ui/section";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

/**
 * People: the team as a plain list with what each one has now, so you can see who is busy or late
 * without opening anyone. Then, for admins, invites nobody has used yet; and people who left,
 * folded away in one row. Tap someone to open their page; + invites (whoever can).
 */
export default function PeopleScreen(): JSX.Element {
  const page = usePeoplePage();
  const { now, pending } = page;
  // Someone who deleted their account stays in the list, last and greyed out; there's no page to open.
  const deleted = page.deactivated.filter((person) => person.isDeleted);
  const deactivated = page.deactivated.filter((person) => !person.isDeleted);
  const board = useQuery(api.tasks.board, {});
  const c = usePageColors();
  const [showsGone, setShowsGone] = useState(false);

  const invite = page.canInvite ? (
    <RoundButton symbol={symbols.add} label="Invite someone" onPress={page.invite} />
  ) : undefined;

  if (!page.loaded || board === undefined) {
    return (
      <DetailPage title="People" action={invite}>
        <PageLoading />
      </DetailPage>
    );
  }

  return (
    <DetailPage title="People" action={invite}>
      <View style={{ gap: 26 }}>
        <LineList
          lines={[
            ...teamLines(page.active, board, {
              myId: page.me._id,
              headId: page.me.team?.headId ?? null,
              now,
              onOpen: (person) => page.showPerson(person._id),
            }),
            ...goneLines(deleted, () => undefined),
          ]}
          shown={10}
          empty=""
        />
        {pending.length > 0 ? (
          <Section title="Waiting to join" aside={String(pending.length)}>
            <LineList
              lines={pending.map((inv) => inviteLine(inv, now, () => page.showInvite(inv)))}
              shown={3}
              empty=""
            />
          </Section>
        ) : null}
        {deactivated.length > 0 ? (
          <View>
            <View style={{ height: 1, backgroundColor: c.hairline }} />
            <ListRow
              leading={null}
              leadingWidth={0}
              accessibilityLabel={`No longer on the team, ${deactivated.length}`}
              accessibilityHint={showsGone ? "Hides them" : "Shows them"}
              isFirst
              minHeight={56}
              onPress={() => setShowsGone((shown) => !shown)}
            >
              <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>
                No longer on the team
              </Text>
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>
                {deactivated.length}
              </Text>
              <View style={{ transform: [{ rotate: showsGone ? "180deg" : "0deg" }] }}>
                <Sym symbol={symbols.down} size={14} color={c.muted} weight="semibold" />
              </View>
            </ListRow>
            {showsGone ? (
              <LineList
                lines={goneLines(deactivated, (person) => page.showPerson(person._id))}
                empty=""
              />
            ) : null}
          </View>
        ) : null}
      </View>
      {page.overlays}
    </DetailPage>
  );
}
