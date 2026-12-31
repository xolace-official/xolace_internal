import type { JSX } from "react";
import { View } from "react-native";

import { AnswerRow } from "@/components/settings/answer-row";
import { SettingNote } from "@/components/settings/setting-row";
import { clock, hoursLabel, RULE_QUESTIONS, timeValue } from "@/components/team-rules/rules";
import { useTeamRules } from "@/components/team-rules/use-team-rules";
import { DetailPage, PageLoading } from "@/components/ui/detail-page";

/**
 * Profile → My team → Team rules: the few rules Cadence runs on, each a question with its answer. Everyone
 * can read them; admins tap one to change it (the server checks that too, convex/settings.ts).
 */
export default function TeamRulesScreen(): JSX.Element {
  const { canEdit, loaded, rules, reviewerName, warning, lateHours, edit, overlay } =
    useTeamRules();
  return (
    <DetailPage
      title="Team rules"
      subtitle={
        canEdit
          ? "The same for everyone. Tap one to change it."
          : "The same for everyone. Ask the head of your team to change one."
      }
    >
      {!loaded ? (
        <PageLoading />
      ) : (
        <View style={{ gap: 14 }}>
          <View>
            <AnswerRow
              isFirst
              question={RULE_QUESTIONS.reviewer}
              answer={reviewerName}
              note={warning}
              onPress={edit("reviewer")}
            />
            <AnswerRow
              question={RULE_QUESTIONS.morningDigestTime}
              answer={clock(timeValue(rules, "morningDigestTime"))}
              onPress={edit("morningDigestTime")}
            />
            <AnswerRow
              question={RULE_QUESTIONS.dailyLogReminderTime}
              answer={`${clock(timeValue(rules, "dailyLogReminderTime"))}, on weekdays`}
              onPress={edit("dailyLogReminderTime")}
            />
            <AnswerRow
              question={RULE_QUESTIONS.lateWindow}
              answer={`Asked less than ${hoursLabel(lateHours)} before`}
              onPress={edit("lateWindow")}
            />
          </View>
          <SettingNote>Times and days are in GMT.</SettingNote>
        </View>
      )}
      {overlay}
    </DetailPage>
  );
}
