import { useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { longDate } from "@convex/lib/dates";

import { useIsOffline } from "@/components/offline-banner";
import { Avatar } from "@/components/people/avatar";
import { FormError } from "@/components/planning/form-error";
import { SwitchAccount } from "@/components/settings/switch-account";
import { SettingNote, SettingRow } from "@/components/settings/setting-row";
import { invitedWords, peopleCount, type TeamRow } from "@/components/teams/invited-words";
import { TeamLogo } from "@/components/teams/team-logo";
import { useUnseenFeedback } from "@/components/ui/bell-button";
import { PageLoading } from "@/components/ui/detail-page";
import { ListRow } from "@/components/ui/list-row";
import { Page } from "@/components/ui/page";
import { RoundButton } from "@/components/ui/round-button";
import { Section } from "@/components/ui/section";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { button } from "@/constants/theme";
import { useOtherAccounts } from "@/lib/accounts";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

/**
 * The first page for whoever runs Cadence, in place of the tabs: the teams still to be set up first,
 * each with a way to email its head again, then the ones using it. + makes a new one; their picture
 * opens Settings.
 */
export function TeamsHome(): JSX.Element {
  const user = useSignedInUser();
  const router = useRouter();
  const teams = useQuery(api.teams.list, {});
  const emailAgain = useMutation(api.teams.emailHeadAgain);
  const toast = useToast();
  const isOffline = useIsOffline();
  const now = useNow();
  const c = usePageColors();
  const [sendingTo, setSendingTo] = useState<Id<"teams"> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function again(teamId: Id<"teams">) {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setSendingTo(teamId);
    try {
      await emailAgain({ teamId });
      toast("Sent again");
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSendingTo(null);
    }
  }

  const newFeedback = useUnseenFeedback();
  const canSwitch = useOtherAccounts().length > 0;
  const waiting = (teams ?? []).filter((team) => team.status === "setup");
  const using = (teams ?? []).filter((team) => team.status !== "setup");

  const row = (team: TeamRow, detail: string, isFirst: boolean) => (
    <ListRow
      key={team._id}
      leading={<TeamLogo size={46} name={team.name} logo={team.logo} />}
      leadingWidth={46}
      accessibilityLabel={`${team.name}, ${detail}`}
      isFirst={isFirst}
      onPress={() =>
        router.push({ pathname: "/settings/teams/[teamId]", params: { teamId: team._id } })
      }
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          numberOfLines={1}
          style={{ fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: c.text }}
        >
          {team.name}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
          {detail}
        </Text>
      </View>
      {team.status === "setup" && team.invited !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Email ${team.invited.name} again`}
          accessibilityState={{ busy: sendingTo === team._id }}
          disabled={sendingTo !== null}
          onPress={() => void again(team._id)}
          style={({ pressed }) => ({
            height: button.small,
            justifyContent: "center",
            paddingHorizontal: 16,
            borderRadius: 999,
            backgroundColor: c.panelHigh,
            opacity: pressed || sendingTo === team._id ? 0.6 : 1,
          })}
        >
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.text }}>
            {sendingTo === team._id ? "Sending…" : "Email again"}
          </Text>
        </Pressable>
      ) : (
        <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />
      )}
    </ListRow>
  );

  return (
    <Page
      title="Teams"
      floating={canSwitch ? <SwitchAccount /> : undefined}
      action={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <RoundButton
            symbol={symbols.add}
            label="New team"
            onPress={() => router.push("/settings/teams/new")}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push("/settings")}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <Avatar size={button.small} name={user.name} />
          </Pressable>
        </View>
      }
    >
      {teams === undefined ? (
        <PageLoading />
      ) : (
        <View style={{ gap: 26 }}>
          <FormError message={error} />
          <SettingRow
            isFirst
            symbol={symbols.feedback}
            title="Feedback"
            detail={newFeedback > 0 ? `${newFeedback} new` : "What people say about Cadence"}
            onPress={() => router.push("/feedback")}
          />
          {waiting.length > 0 ? (
            <Section title="Not set up yet">
              <View>
                {waiting.map((team, i) =>
                  row(
                    team,
                    team.invited !== null
                      ? invitedWords(team.invited, now)
                      : `${team.headName ?? "Its head"} is setting it up`,
                    i === 0
                  )
                )}
              </View>
            </Section>
          ) : null}
          <Section title="Using Cadence" aside={String(using.length)}>
            <View>
              {using.map((team, i) =>
                row(
                  team,
                  team.status === "paused"
                    ? "Paused"
                    : team.closesAt !== null
                      ? `Closes on ${longDate(team.closesAt)}`
                      : peopleCount(team.people),
                  i === 0
                )
              )}
              {using.length === 0 ? (
                <SettingNote>
                  {waiting.length === 0
                    ? "No teams yet. Tap + to make the first one."
                    : "A team shows here once its head has set it up."}
                </SettingNote>
              ) : null}
            </View>
          </Section>
        </View>
      )}
    </Page>
  );
}
