import { useMutation } from "convex/react";
import { useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import { REACTIONS, type Reaction } from "@convex/lib/validators";

import { FormError } from "@/components/planning/form-error";
import { useIsOffline } from "@/components/offline-banner";
import { fonts, usePageColors } from "@/components/ui/theme";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { REACTION_LABELS } from "@/constants/labels";
import { getErrorMessage } from "@/lib/errors";
import { tick } from "@/lib/haptics";
import { useSignedInUser } from "@/lib/use-current-user";

import { listNames, othersIn, shortNameOf, type FeedbackItem } from "./someone";

/**
 * A quick answer without words: tap one to react, tap it again to take it back. What the
 * others chose shows underneath, with their names.
 */
export function Reactions({ feedback }: { feedback: FeedbackItem }): JSX.Element {
  const c = usePageColors();
  const me = useSignedInUser();
  const react = useMutation(api.feedback.react);
  const isOffline = useIsOffline();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const all = feedback.reactions ?? [];
  const mine = all.find((reaction) => reaction.userId === me._id)?.as;
  // Whoever runs Cadence is in it without an id.
  const nameById = (id: string) => {
    const who = othersIn(feedback);
    const found =
      who.find(({ person }) => person?._id === id) ?? who.find((w) => w.person === null);
    return found === undefined ? "Someone" : shortNameOf(found);
  };
  const theirs = REACTIONS.map((as) => ({
    as,
    names: all.filter((r) => r.as === as && r.userId !== me._id).map((r) => nameById(r.userId)),
  })).filter(({ names }) => names.length > 0);

  async function pick(as: Reaction) {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    tick();
    setError(null);
    setIsBusy(true);
    try {
      await react({ feedbackId: feedback._id, as: as === mine ? null : as });
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {REACTIONS.map((as) => {
          const { emoji, label } = REACTION_LABELS[as];
          const isMine = as === mine;
          return (
            <Pressable
              key={as}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isMine, busy: isBusy }}
              disabled={isBusy}
              onPress={() => void pick(as)}
              style={({ pressed }) => ({
                flex: 1,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.panelHigh,
                borderWidth: 2,
                borderColor: isMine ? c.text : c.panelHigh,
                transform: [{ scale: pressed ? 0.92 : 1 }],
              })}
            >
              <Text allowFontScaling={false} style={{ fontSize: 20 }}>
                {emoji}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {theirs.map(({ as, names }) => (
        <Text key={as} style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
          {REACTION_LABELS[as].emoji} {REACTION_LABELS[as].label}: {listNames(names)}
        </Text>
      ))}
      <FormError message={error} />
    </View>
  );
}
