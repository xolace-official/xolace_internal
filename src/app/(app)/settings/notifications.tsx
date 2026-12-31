import { useMutation, useQuery } from "convex/react";
import { isRunningInExpoGo } from "expo";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import type { PushKind } from "@convex/lib/validators";

import { useIsOffline } from "@/components/offline-banner";
import { FormError } from "@/components/planning/form-error";
import { SettingNote, SwitchRow } from "@/components/settings/setting-row";
import { clock, timeValue } from "@/components/team-rules/rules";
import { DetailPage, PageLoading } from "@/components/ui/detail-page";
import { Section } from "@/components/ui/section";
import { symbols, type SymbolSpec } from "@/components/ui/sym";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { tick } from "@/lib/haptics";
import { useCan } from "@/lib/use-can";
import { useSignedInUser } from "@/lib/use-current-user";

type Row = { kind: PushKind; symbol: SymbolSpec; title: string; detail: string };

const ABOUT: Row[] = [
  {
    kind: "tasks",
    symbol: symbols.tabTasks,
    title: "Tasks",
    detail: "New for me, checked, sent back",
  },
  {
    kind: "to_check",
    symbol: symbols.waitingLine,
    title: "Things to check",
    detail: "Work, ideas and requests waiting for me",
  },
  { kind: "talks", symbol: symbols.notes, title: "Meeting notes", detail: "Something is for me" },
  {
    kind: "chats",
    symbol: symbols.tabTalks,
    title: "Chats",
    detail: "New messages, except in chats I muted",
  },
];
const DAILY: Row[] = [
  { kind: "summary", symbol: symbols.sun, title: "Morning summary", detail: "What's due and late" },
  {
    kind: "log_reminder",
    symbol: symbols.tabLogs,
    title: "Log reminder",
    detail: "If today's log isn't written",
  },
];

/** Settings → Notifications: which ones you get. Yours alone; the times are the team's. */
export default function NotificationsScreen(): JSX.Element {
  const user = useSignedInUser();
  const canSetRules = useCan("rules", "edit");
  const rules = useQuery(api.settings.list);
  // The switch moves at once; the server catches up (and puts it back if it refuses).
  const setPush = useMutation(api.account.setPush).withOptimisticUpdate((store, change) => {
    const me = store.getQuery(api.users.me);
    if (me === undefined || me === null) return;
    const others = me.mutedPushes.filter((kind) => kind !== change.kind);
    store.setQuery(
      api.users.me,
      {},
      { ...me, mutedPushes: change.isOn ? others : [...others, change.kind] }
    );
  });
  const isOffline = useIsOffline();
  const [error, setError] = useState<string | null>(null);

  if (rules === undefined) {
    return (
      <DetailPage title="Notifications">
        <PageLoading />
      </DetailPage>
    );
  }

  async function change(kind: PushKind, isOn: boolean) {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    tick();
    try {
      await setPush({ kind, isOn });
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }
  const list = (rows: Row[]) => (
    <View>
      {rows.map(({ kind, ...row }, i) => (
        <SwitchRow
          key={kind}
          {...row}
          isFirst={i === 0}
          isOn={!user.mutedPushes.includes(kind)}
          onChange={(isOn) => void change(kind, isOn)}
        />
      ))}
    </View>
  );
  const at = (key: "morningDigestTime" | "dailyLogReminderTime") => clock(timeValue(rules, key));

  return (
    <DetailPage title="Notifications">
      <View style={{ gap: 26 }}>
        <Section title="Tell me about">{list(ABOUT)}</Section>
        <Section title="Every day">{list(DAILY)}</Section>
        <FormError message={error} />
        <SettingNote>
          {`The summary comes at ${at("morningDigestTime")} and the reminder at ${at("dailyLogReminderTime")} on weekdays. ${
            canSetRules
              ? "You can change the times in Team rules."
              : "They're set for the whole team, in Team rules."
          }`}
        </SettingNote>
        {isRunningInExpoGo() ? (
          <SettingNote>
            Notifications can&apos;t reach Expo Go. They start once Cadence is installed as its own
            app; what you choose here is kept.
          </SettingNote>
        ) : null}
      </View>
    </DetailPage>
  );
}
