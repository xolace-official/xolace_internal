import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import type { JSX } from "react";
import { View, type ViewStyle } from "react-native";

import { api } from "@convex/_generated/api";

import { RoundButton } from "./round-button";
import { symbols } from "./sym";
import { usePageColors } from "./theme";

/** How many changes by others you haven't looked at yet (the bell's dot, and the Profile tab's). */
export function useUnseen(): number {
  return useQuery(api.activity.seen)?.unseen ?? 0;
}

/** How much feedback from others you haven't looked at yet (Profile's Feedback row, and its tab). */
export function useUnseenFeedback(): number {
  return useQuery(api.feedback.seen)?.unseen ?? 0;
}

/** Profile's bell: opens the team's activity, with a dot when there's something you haven't seen. */
export function BellButton(): JSX.Element {
  const router = useRouter();
  const unseen = useUnseen();
  return (
    <View>
      <RoundButton
        symbol={symbols.bell}
        label={unseen > 0 ? `Activity, ${unseen} new` : "Activity"}
        onPress={() => router.push("/activity")}
      />
      {unseen > 0 ? <NewDot style={{ top: 10, right: 11 }} /> : null}
    </View>
  );
}

/** The small red dot that says there's something new, ringed so it reads on top of an icon. */
export function NewDot({ style }: { style: ViewStyle }): JSX.Element {
  const c = usePageColors();
  return (
    <View
      style={[
        {
          position: "absolute",
          width: 10,
          height: 10,
          borderRadius: 5,
          borderWidth: 1.5,
          borderColor: c.page,
          backgroundColor: c.danger,
        },
        style,
      ]}
    />
  );
}
