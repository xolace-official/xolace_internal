import { useAction, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatDeadline } from "@convex/lib/dates";

import { teamWords } from "@/components/activity/describe";
import { Avatar } from "@/components/people/avatar";
import { FormError } from "@/components/planning/form-error";
import { AnswerRow } from "@/components/settings/answer-row";
import { SettingRow } from "@/components/settings/setting-row";
import { YourLogo } from "@/components/settings/your-picture";
import { SureSheet } from "@/components/teams/sure-sheet";
import { TEAM_DETAILS, TeamDetailSheet, type TeamDetail } from "@/components/teams/team-details";
import { TeamLogo } from "@/components/teams/team-logo";
import { useTeamCopy } from "@/components/teams/use-team-copy";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { MenuRow, PopupMenu } from "@/components/ui/popup-menu";
import { RoundButton } from "@/components/ui/round-button";
import { Fact, Section } from "@/components/ui/section";
import { SelectList } from "@/components/ui/select-list";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

/**
 * Profile → My team: its logo, what it does and how to reach it, for everyone on it. Its head
 * taps a line to change it, hands over to someone else, takes a copy of everything, and sees what
 * whoever runs Cadence did to the team. The menu at the top right opens the people and the team rules.
 */
export default function YourTeamScreen(): JSX.Element {
  const team = useQuery(api.myTeam.get);
  const router = useRouter();
  const copy = useTeamCopy();
  const now = useNow();
  const c = usePageColors();
  const [open, setOpen] = useState<TeamDetail | "hand-over" | null>(null);
  const close = () => setOpen(null);

  if (team === undefined) {
    return (
      <DetailPage title="My team">
        <PageLoading shape="detail" />
      </DetailPage>
    );
  }
  if (team === null) {
    return (
      <DetailPage title="My team">
        <PageNotFound message="You're not on a team yet." />
      </DetailPage>
    );
  }

  const detail = (key: TeamDetail, empty: string, isFirst = false) =>
    // Nothing written, and nobody here who could: no row.
    team[key] === "" && !team.isHead ? null : (
      <AnswerRow
        question={TEAM_DETAILS[key].label}
        answer={team[key] === "" ? empty : team[key]}
        isEmpty={team[key] === ""}
        isFirst={isFirst}
        onPress={team.isHead ? () => setOpen(key) : undefined}
      />
    );

  return (
    <DetailPage
      title="My team"
      action={
        // One place for the team's other pages: a new one is another row here.
        <PopupMenu
          width={210}
          trigger={(show) => <RoundButton symbol={symbols.more} label="More" onPress={show} />}
        >
          {(shut) => (
            <>
              <MenuRow
                label="People"
                symbol={symbols.people}
                onPress={() => shut(() => router.push("/settings/people"))}
              />
              <MenuRow
                label="Team rules"
                symbol={symbols.rules}
                onPress={() => shut(() => router.push("/settings/team-rules"))}
              />
            </>
          )}
        </PopupMenu>
      }
      subtitle={
        team.isHead ? "Everyone on the team sees this. Tap a line to change it." : undefined
      }
    >
      <View style={{ gap: 26 }}>
        <View style={{ alignItems: "center" }}>
          {team.isHead ? (
            <YourLogo name={team.name} logo={team.logo} />
          ) : (
            <TeamLogo size={104} name={team.name} logo={team.logo} />
          )}
        </View>
        <View>
          {detail("name", "", true)}
          {detail("about", "Add a few words")}
          <AnswerRow question="Head" answer={team.head?.name ?? "Nobody yet"} />
          {detail("phone", "Add a number")}
          {detail("email", "Add an email")}
          {team.isHead ? (
            <AnswerRow
              question="Who can join"
              answer={
                team.domain === "" ? "Anyone you invite" : `Only people with a ${team.domain} email`
              }
              onPress={() => setOpen("domain")}
            />
          ) : null}
        </View>
        {team.isHead ? (
          <>
            <View style={{ gap: 8 }}>
              <SettingRow
                isFirst
                symbol={symbols.copyOut}
                title={copy.isBusy ? "Making the copy…" : "Get a copy of everything"}
                detail="Tasks, talks and logs, as a page to keep"
                onPress={() => void copy.open()}
              />
              <FormError message={copy.error} />
              <SettingRow
                symbol={symbols.head}
                title="Hand over"
                detail="Someone else becomes the head"
                onPress={() => setOpen("hand-over")}
              />
            </View>
            {team.byCadence.length > 0 ? (
              <Section title="What Cadence did">
                <View>
                  {team.byCadence.map((entry, i) => (
                    <Fact
                      key={entry._id}
                      isFirst={i === 0}
                      label={formatDeadline(entry.at, now)}
                      value={capital(teamWords(entry.action, entry.after))}
                    />
                  ))}
                </View>
                <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
                  They can see and manage your people, and read their logs. They can&apos;t open
                  your tasks or talks.
                </Text>
              </Section>
            ) : null}
          </>
        ) : null}
      </View>

      {open === "hand-over" ? (
        <HandOverSheet onClose={close} />
      ) : open !== null ? (
        <TeamDetailSheet detail={open} value={team[open]} onClose={close} />
      ) : null}
    </DetailPage>
  );
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

function HandOverSheet({ onClose }: { onClose: () => void }): JSX.Element {
  const me = useSignedInUser();
  const handOver = useAction(api.myTeam.handOver);
  const toast = useToast();
  const people = (useQuery(api.users.list) ?? []).filter((p) => p.isActive && p._id !== me._id);
  const [userId, setUserId] = useState<Id<"users"> | null>(null);
  const next = people.find((person) => person._id === userId);
  return (
    <SureSheet
      title="Hand over"
      note={
        people.length === 0
          ? "There's nobody else on the team yet. Invite them first."
          : "They become the head of the team straight away. You stay an admin, and only they can give it back."
      }
      label={next === undefined ? "Hand over" : `Hand over to ${next.name.split(" ")[0] ?? ""}`}
      problem={userId === null ? "Choose who takes over." : null}
      onConfirm={async (password) => {
        if (next === undefined) return;
        await handOver({ userId: next._id, password });
        toast(`${next.name} is the head now`);
      }}
      onClose={onClose}
    >
      <SelectList
        label="Who takes over"
        options={people.map((person) => ({
          value: person._id,
          label: person.name,
          description: person.title === "" ? undefined : person.title,
          leading: <Avatar size={40} name={person.name} />,
        }))}
        selected={userId === null ? [] : [userId]}
        onPick={setUserId}
      />
    </SureSheet>
  );
}
