import { useState, type JSX } from "react";
import { View } from "react-native";

import type { Id } from "@convex/_generated/dataModel";
import { ACCESS_AREAS, reaches, type Access, type AccessArea } from "@convex/lib/access";

import { AnswerRow } from "@/components/settings/answer-row";
import { SettingNote } from "@/components/settings/setting-row";
import { Section } from "@/components/ui/section";
import { useSignedInUser } from "@/lib/use-current-user";

import { AccessSheet } from "./access-sheet";
import { ACCESS_WORDS, levelLabel } from "./access-words";

/**
 * What someone can do, part by part, for everyone on the team to see. Whoever manages people taps
 * a row to change it (`canChange`).
 */
export function AccessSection({
  person,
  isYou,
  isHead,
  canChange,
}: {
  person: { _id: Id<"users">; name: string; can: Access };
  isYou: boolean;
  isHead: boolean;
  canChange: boolean;
}): JSX.Element {
  const [open, setOpen] = useState<AccessArea | null>(null);
  const mine = useSignedInUser().can;
  const first = person.name.trim().split(/\s+/)[0] ?? person.name;
  return (
    <Section title={`What ${isYou ? "you" : first} can do`}>
      {isHead ? (
        <SettingNote>
          {isYou
            ? "Everything: you're the head of the team."
            : `Everything: ${first} is the head of the team.`}
        </SettingNote>
      ) : (
        <View style={{ gap: 12 }}>
          <View>
            {ACCESS_AREAS.map((area, i) => (
              <AnswerRow
                key={area}
                isFirst={i === 0}
                question={ACCESS_WORDS[area].title}
                answer={levelLabel(area, person.can[area])}
                // What they have and you don't isn't yours to change.
                onPress={
                  canChange && reaches(mine, area, person.can[area])
                    ? () => setOpen(area)
                    : undefined
                }
              />
            ))}
          </View>
          <SettingNote>
            Everyone can see the Board, suggest ideas, update their own tasks and write their log.
          </SettingNote>
        </View>
      )}
      {open !== null ? (
        <AccessSheet area={open} person={person} onClose={() => setOpen(null)} />
      ) : null}
    </Section>
  );
}
