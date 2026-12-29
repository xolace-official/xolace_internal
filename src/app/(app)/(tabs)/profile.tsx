import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";

import { useToday, weekDates } from "@/components/logs/log-days";
import { Avatar } from "@/components/people/avatar";
import { useSignOut } from "@/components/settings/use-sign-out";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ListRow, RowIcon } from "@/components/ui/list-row";
import { BellButton } from "@/components/ui/bell-button";
import { Page } from "@/components/ui/page";
import { PeopleStack } from "@/components/ui/people-stack";
import { Bone, Skeleton } from "@/components/ui/skeleton";
import { Sym, symbols, type SymbolSpec } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { roleLabel } from "@/constants/labels";
import { useSignedInUser } from "@/lib/use-current-user";

/**
 * You, after Airbnb's profile: a card with your picture and name, your logs and the team side by
 * side, today's log, then plain rows for everything else. The bell opens the team's activity.
 */
export default function ProfileScreen(): JSX.Element {
  const user = useSignedInUser();
  const router = useRouter();
  const c = usePageColors();
  const { today } = useToday();
  const week = weekDates(today);
  const logs = useQuery(api.dailyLogs.range, { userId: user._id, from: week[0], to: week[6] });
  const everyone = useQuery(api.users.list);
  const team = (everyone ?? []).filter((person) => person.isActive);
  const { signOut, isSigningOut, error } = useSignOut();

  const logged = new Set(logs?.logs.map((log) => log.date));
  const wroteToday = logged.has(today);
  const myLogs = () => router.push({ pathname: "/logs/[userId]", params: { userId: user._id } });
  const [isLeaving, setIsLeaving] = useState(false);

  const rows: { title: string; symbol: SymbolSpec; onPress: () => void }[] = [
    ...(user.isSuperAdmin
      ? [{ title: "Teams", symbol: symbols.teams, onPress: () => router.push("/settings/teams") }]
      : []),
    { title: "Settings", symbol: symbols.settings, onPress: () => router.push("/settings") },
    {
      title: "Account",
      symbol: symbols.account,
      onPress: () => router.push("/settings/account"),
    },
    ...(user.team !== null
      ? [
          {
            title: "Your team",
            symbol: symbols.people,
            onPress: () => router.push("/settings/team"),
          },
        ]
      : []),
    {
      title: "Team rules",
      symbol: symbols.rules,
      onPress: () => router.push("/settings/team-rules"),
    },
  ];
  const cardTitle = { fontFamily: fonts.semibold, fontSize: 17, color: c.text } as const;
  const rowTitle = { flex: 1, fontFamily: fonts.medium, fontSize: 17, color: c.text } as const;

  return (
    <Page title="Profile" action={<BellButton />}>
      <View style={{ gap: 16 }}>
        <View style={{ flexDirection: "row" }}>
          <Card
            label={`${user.name}, ${user.title}. Opens your account.`}
            onPress={() => router.push("/settings/account")}
          >
            <View style={{ alignItems: "center", paddingVertical: 28, gap: 14 }}>
              <Avatar size={104} name={user.name} tone="primary" />
              <View style={{ alignItems: "center", gap: 2, paddingHorizontal: 20 }}>
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: 26,
                    letterSpacing: -0.6,
                    textAlign: "center",
                    color: c.text,
                  }}
                >
                  {user.name}
                </Text>
                <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: c.muted }}>
                  {[user.title, roleLabel(user, user.team)].filter(Boolean).join(", ")}
                </Text>
              </View>
            </View>
          </Card>
        </View>

        <View style={{ flexDirection: "row", gap: 16 }}>
          <Card label={`My logs. ${logged.size} written this week.`} onPress={myLogs}>
            <View style={{ alignItems: "center", paddingVertical: 24, gap: 18 }}>
              {/* This week's weekdays: a full bar for each day with a log. */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 44 }}>
                {week.slice(0, 5).map((date) => (
                  <View
                    key={date}
                    style={{
                      width: 14,
                      height: 44,
                      borderRadius: 7,
                      backgroundColor: logged.has(date) ? c.text : c.panelHigh,
                    }}
                  />
                ))}
              </View>
              <Text style={cardTitle}>My logs</Text>
            </View>
          </Card>
          <Card
            label={`Team. ${team.length} people.`}
            onPress={() => router.push("/settings/people")}
          >
            <View style={{ alignItems: "center", paddingVertical: 24, gap: 18 }}>
              {everyone === undefined ? (
                <Skeleton>
                  <Bone width={92} height={44} />
                </Skeleton>
              ) : (
                <PeopleStack size={44} people={team.map((p) => ({ id: p._id, name: p.name }))} />
              )}
              <Text style={cardTitle}>Team</Text>
            </View>
          </Card>
        </View>

        {logs === undefined ? (
          <Skeleton>
            <Bone width="100%" height={92} radius={24} />
          </Skeleton>
        ) : (
          <View style={{ flexDirection: "row" }}>
            <Card
              label={wroteToday ? "Today's log is written. Opens your logs." : "Write today's log"}
              onPress={wroteToday ? myLogs : () => router.push("/logs/write")}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 18, padding: 22 }}>
                <Sym symbol={wroteToday ? symbols.check : symbols.write} size={28} color={c.text} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={cardTitle}>
                    {wroteToday ? "Today's log is written" : "Write today's log"}
                  </Text>
                  <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
                    {wroteToday
                      ? "You can change it until the day ends."
                      : "A few words on what you did."}
                  </Text>
                </View>
              </View>
            </Card>
          </View>
        )}

        <View style={{ paddingTop: 8 }}>
          {rows.map(({ title, symbol, onPress }, i) => (
            <ListRow
              key={title}
              leading={<RowIcon symbol={symbol} />}
              leadingWidth={28}
              accessibilityLabel={title}
              isFirst={i === 0}
              hasLine={false}
              minHeight={58}
              onPress={onPress}
            >
              <Text style={rowTitle}>{title}</Text>
              <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />
            </ListRow>
          ))}
          <View style={{ height: 1, marginVertical: 12, backgroundColor: c.hairline }} />
          <ListRow
            leading={<RowIcon symbol={symbols.signOut} />}
            leadingWidth={28}
            accessibilityLabel="Log out"
            isFirst
            minHeight={58}
            onPress={() => setIsLeaving(true)}
          >
            <Text style={rowTitle}>{isSigningOut ? "Logging out…" : "Log out"}</Text>
          </ListRow>
          {error !== null ? (
            <Text
              accessibilityRole="alert"
              style={{ fontFamily: fonts.medium, fontSize: 14, color: c.danger }}
            >
              {error}
            </Text>
          ) : null}
        </View>
      </View>
      {isLeaving ? (
        <ConfirmDialog
          action={{
            key: "log-out",
            label: "Log out",
            destructive: true,
            confirm: {
              title: "Log out?",
              message: "You'll need your email and password to come back.",
              label: "Log out",
            },
            // Signing out swaps the whole app, so it waits until this has closed.
            run: () => Promise.resolve(),
          }}
          onClose={(isDone) => {
            setIsLeaving(false);
            if (isDone) void signOut();
          }}
        />
      ) : null}
    </Page>
  );
}
