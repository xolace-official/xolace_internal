import Constants from "expo-constants";
import { useState, type JSX } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { ProblemSheet } from "@/components/settings/account-sheets";
import { SettingNote, SettingRow } from "@/components/settings/setting-row";
import { DetailPage } from "@/components/ui/detail-page";
import { Section } from "@/components/ui/section";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

const QUESTIONS = [
  {
    question: "How does a task get done?",
    answer:
      "It has one owner and one deadline. The owner works on it and sends it in when it's finished. Someone else checks it, and only then is it done.",
  },
  {
    question: "What if I need more time?",
    answer:
      "Open the task and ask for more time, with a new date and a reason. An admin says yes or no. The first deadline is kept, so everyone can see it moved.",
  },
  {
    question: "What are talks for?",
    answer:
      "After a meeting, write down what you talked about. Each thing stays on the list until it's done, decided or dropped, so nothing is forgotten.",
  },
  {
    question: "When do I write my log?",
    answer:
      "Every weekday, before midnight GMT. A few words are enough. After midnight the day is locked, and a day without a log counts as missed.",
  },
  {
    question: "I forgot my password",
    answer:
      "Ask an admin for a reset code. On the sign-in screen, tap Forgot password? and enter it.",
  },
] as const;

/** Settings → Help: the questions people ask, one open at a time, and a way to report a problem. */
export default function HelpScreen(): JSX.Element {
  const c = usePageColors();
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [isReporting, setIsReporting] = useState(false);
  return (
    <DetailPage canRefresh={false} title="Help">
      <View style={{ gap: 26 }}>
        <Section title="How it works">
          <View>
            {QUESTIONS.map(({ question, answer }, i) => {
              const isOpen = openAt === i;
              return (
                <View
                  key={question}
                  style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.hairline }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    aria-expanded={isOpen}
                    onPress={() => setOpenAt(isOpen ? null : i)}
                    style={({ pressed }) => ({
                      minHeight: 58,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <Text
                      style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, color: c.text }}
                    >
                      {question}
                    </Text>
                    <View style={{ transform: [{ rotate: isOpen ? "180deg" : "0deg" }] }}>
                      <Sym symbol={symbols.down} size={14} color={c.muted} weight="semibold" />
                    </View>
                  </Pressable>
                  {isOpen ? (
                    <View style={{ paddingBottom: 18 }}>
                      <SettingNote>{answer}</SettingNote>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Section>
        <Section title="Something not right?">
          <SettingRow
            isFirst
            symbol={symbols.write}
            title="Report a problem"
            detail="It goes to the admins"
            onPress={() => setIsReporting(true)}
          />
        </Section>
      </View>
      {isReporting ? (
        <ProblemSheet
          version={Constants.expoConfig?.version ?? "?"}
          phone={`${Platform.OS} ${String(Platform.Version)}`}
          onClose={() => setIsReporting(false)}
        />
      ) : null}
    </DetailPage>
  );
}
