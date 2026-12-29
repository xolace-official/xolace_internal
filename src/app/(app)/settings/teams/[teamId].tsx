import { useAction, useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Share, Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { TEAM_CLOSE_DAYS, TEAM_LIMITS } from "@convex/lib/constants";
import { formatDeadline, longDate } from "@convex/lib/dates";
import { formatInviteCode } from "@convex/lib/inviteCodes";

import { Field } from "@/components/planning/field";
import { SettingNote, SettingRow } from "@/components/settings/setting-row";
import { HeadFields, headProblem } from "@/components/teams/head-fields";
import { invitedWords, peopleCount } from "@/components/teams/invited-words";
import { memberLines } from "@/components/people/people-lines";
import { PicturesOf } from "@/components/people/pictures";
import { SuperAdminOnly } from "@/components/teams/super-admin-only";
import { SureSheet } from "@/components/teams/sure-sheet";
import { TeamLogo } from "@/components/teams/team-logo";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { LineList } from "@/components/ui/line-list";
import { RoundButton } from "@/components/ui/round-button";
import { SaveSheet } from "@/components/ui/save-sheet";
import { Fact, Section } from "@/components/ui/section";
import { SheetScrollView } from "@/components/ui/sheet";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { useNow } from "@/lib/use-now";

type Open = "name" | "head" | "pause" | "close" | "start" | "email" | null;

/**
 * One team, for whoever runs Cadence: who leads it, how to reach them, how many people it has, and
 * pausing, closing or starting it again. Never what the team wrote.
 */
export default function TeamScreen(): JSX.Element {
  return (
    <SuperAdminOnly>
      <Team />
    </SuperAdminOnly>
  );
}

function Team(): JSX.Element {
  const { teamId } = useLocalSearchParams<{ teamId: string }>();
  const team = useQuery(api.teams.get, { teamId });
  const everyone = useQuery(api.users.ofTeam, { teamId });
  const router = useRouter();
  const change = useAction(api.teams.change);
  const start = useMutation(api.teams.start);
  const emailAgain = useMutation(api.teams.emailHeadAgain);
  const toast = useToast();
  const now = useNow();
  const c = usePageColors();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  if (team === undefined || everyone === undefined) {
    return (
      <DetailPage>
        <PageLoading shape="detail" />
      </DetailPage>
    );
  }
  if (team === null) {
    return (
      <DetailPage title="Team">
        <PageNotFound message="No team matches this link." />
      </DetailPage>
    );
  }

  const { name, invited, status } = team;
  const line = { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: c.muted } as const;
  const people = peopleCount(team.people);
  const state =
    status === "setup"
      ? "Not set up yet"
      : status === "paused"
        ? `Paused, ${people}`
        : team.closesAt !== null
          ? `Closes for good on ${longDate(team.closesAt)}`
          : people;
  const contact = [team.email, team.phone].filter((text) => text !== "").join("\n");
  const code = invited?.code ?? null;

  return (
    <DetailPage
      title={name}
      action={
        <RoundButton
          symbol={symbols.write}
          label="Change the team's name"
          onPress={() => setOpen("name")}
        />
      }
      hero={
        <View style={{ alignItems: "center", paddingBottom: 22 }}>
          <TeamLogo size={92} name={name} logo={team.logo} />
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={{
              marginTop: 14,
              textAlign: "center",
              fontFamily: fonts.bold,
              fontSize: 26,
              lineHeight: 32,
              letterSpacing: -0.6,
              color: c.text,
            }}
          >
            {name}
          </Text>
          <Text style={{ ...line, marginTop: 4 }}>{state}</Text>
          {team.about !== "" ? (
            <Text style={{ ...line, marginTop: 8, textAlign: "center", color: c.text }}>
              {team.about}
            </Text>
          ) : null}
        </View>
      }
    >
      <View style={{ gap: 22 }}>
        <View>
          {team.headName !== null ? (
            <>
              <Fact isFirst label="Head" value={team.headName} />
              <Fact label="Email" value={team.headEmail ?? ""} />
            </>
          ) : null}
          {invited !== null ? (
            <>
              <Fact
                isFirst={team.headName === null}
                label={team.headName === null ? "Head" : "New head"}
                value={invited.name}
              />
              <Fact
                label={team.headName === null ? "Email" : "Their email"}
                value={invited.email}
              />
              <Fact
                label="Invite"
                value={invitedWords(invited, now)}
                isLate={invited.emailStatus === "failed" || invited.expiresAt < now}
              />
            </>
          ) : null}
          {code !== null ? (
            <Fact
              label="Code"
              value={formatInviteCode(code)}
              hint="Shares it with them"
              onPress={() => {
                Share.share({
                  message: `You're the head of ${name} on Cadence. Tap "I have an invite" in the app, and join with ${invited?.email ?? ""} and the code ${formatInviteCode(code)}.${invited === null ? "" : ` It works until ${formatDeadline(invited.expiresAt, now)}.`}`,
                }).catch(() => {});
              }}
            />
          ) : null}
          {contact !== "" ? <Fact label="Contact" value={contact} /> : null}
          <Fact
            label="Who can join"
            value={
              team.domain === "" ? "Anyone they invite" : `Only people with a ${team.domain} email`
            }
          />
          <Fact label="On Cadence since" value={longDate(team.since)} />
        </View>
        {everyone.length > 0 ? (
          <PicturesOf people={everyone}>
            <Section title="People" aside={String(team.people)}>
              <LineList
                lines={memberLines(everyone, team.headId, (person) =>
                  router.push({
                    pathname: "/settings/teams/people/[userId]",
                    params: { userId: person._id },
                  })
                )}
                shown={8}
                empty=""
              />
            </Section>
          </PicturesOf>
        ) : null}
        <SettingNote>The team sees what you change, as done by Cadence.</SettingNote>
        <View>
          {invited !== null ? (
            <SettingRow
              isFirst
              symbol={symbols.mail}
              title="Email them again"
              detail="With a new code. The old one stops working"
              onPress={() => setOpen("email")}
            />
          ) : null}
          {status !== "closing" ? (
            <SettingRow
              isFirst={invited === null}
              symbol={symbols.head}
              title="Choose a new head"
              detail="If the one now has left, or can't do it"
              onPress={() => setOpen("head")}
            />
          ) : null}
          {status === "paused" || status === "closing" ? (
            <SettingRow
              isFirst={status === "closing" && invited === null}
              symbol={symbols.start}
              title="Start the team again"
              detail="Everyone can come back in"
              onPress={() => setOpen("start")}
            />
          ) : null}
          {status === "active" ? (
            <SettingRow
              symbol={symbols.pause}
              title="Pause the team"
              detail="Nobody can use it for now"
              onPress={() => setOpen("pause")}
            />
          ) : null}
          {status !== "closing" ? (
            <SettingRow
              symbol={symbols.signOut}
              title="Close the team"
              detail={`For good, after ${TEAM_CLOSE_DAYS} days`}
              onPress={() => setOpen("close")}
            />
          ) : null}
        </View>
      </View>

      {open === "name" ? <NameSheet teamId={team._id} name={name} onClose={close} /> : null}
      {open === "head" ? <HeadSheet teamId={team._id} name={name} onClose={close} /> : null}
      {open === "pause" ? (
        <SureSheet
          title={`Pause ${name}?`}
          note={`${team.people === 1 ? "The one person in it" : `Its ${people}`} can't use Cadence until you start it again. Nothing is deleted.`}
          label="Pause the team"
          onConfirm={async (password) => {
            await change({ teamId: team._id, password, change: { kind: "pause" } });
            toast(`${name} paused`);
          }}
          onClose={close}
        />
      ) : null}
      {open === "close" ? (
        <SureSheet
          title={`Close ${name}?`}
          note={`Nobody can use it from today. After ${TEAM_CLOSE_DAYS} days everything in it is erased for good; until then you can start it again.`}
          label="Close the team"
          onConfirm={async (password) => {
            await change({ teamId: team._id, password, change: { kind: "close" } });
            toast(`${name} will close in ${TEAM_CLOSE_DAYS} days`);
          }}
          onClose={close}
        />
      ) : null}
      {open === "start" || open === "email" ? (
        <ConfirmDialog
          action={
            open === "start"
              ? {
                  key: "start",
                  label: "Start again",
                  confirm: {
                    title: `Start ${name} again?`,
                    message: "Everyone can come back in, and everything is as they left it.",
                    label: "Start again",
                  },
                  run: async () => {
                    await start({ teamId: team._id });
                    toast(`${name} is back`);
                  },
                }
              : {
                  key: "email",
                  label: "Email again",
                  confirm: {
                    title: `Email ${invited?.name ?? "them"} again?`,
                    message: "They get a new code, and the old one stops working.",
                    label: "Email again",
                  },
                  run: async () => {
                    await emailAgain({ teamId: team._id });
                    toast("Sent again");
                  },
                }
          }
          onClose={close}
        />
      ) : null}
    </DetailPage>
  );
}

function NameSheet({
  teamId,
  name: current,
  onClose,
}: {
  teamId: Id<"teams">;
  name: string;
  onClose: () => void;
}): JSX.Element {
  const rename = useMutation(api.teams.rename);
  const toast = useToast();
  const [name, setName] = useState(current);
  return (
    <SaveSheet
      title="Team name"
      note="The rest is the head's to change."
      isChanged={name.trim() !== current}
      problem={name.trim() === "" ? "Enter the team's name." : null}
      onSave={async () => {
        await rename({ teamId, name });
        toast("Name changed");
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14 }}>
        <Field
          label="Everyone on the team sees this"
          accessibilityLabel="Team name"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          maxLength={TEAM_LIMITS.name}
          autoFocus
        />
      </SheetScrollView>
    </SaveSheet>
  );
}

function HeadSheet({
  teamId,
  name,
  onClose,
}: {
  teamId: Id<"teams">;
  name: string;
  onClose: () => void;
}): JSX.Element {
  const change = useAction(api.teams.change);
  const toast = useToast();
  const [head, setHead] = useState({ headName: "", headEmail: "" });
  const { headName, headEmail } = head;
  return (
    <SureSheet
      title="Choose a new head"
      note={`Someone already on ${name} takes over straight away. Anyone else gets an email, and takes over when they join.`}
      label="Make them the head"
      problem={headProblem(headName, headEmail)}
      onConfirm={async (password) => {
        await change({
          teamId,
          password,
          change: { kind: "head", name: headName, email: headEmail },
        });
        toast("New head chosen");
      }}
      onClose={onClose}
    >
      <HeadFields
        name={headName}
        email={headEmail}
        hint="The email they use, or will use, for Cadence."
        onChange={(part) => setHead((before) => ({ ...before, ...part }))}
      />
    </SureSheet>
  );
}
