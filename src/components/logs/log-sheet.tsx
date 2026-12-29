import type { JSX } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/people/avatar";
import { PillButton } from "@/components/ui/pill-button";
import { Sheet, SheetScrollView, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";

import type { DayPerson, LogView } from "./log-days";
import { LogBody } from "./log-body";

/** Where a log's card leads once it has closed (iOS won't open a page over a closing card). */
export type LogNext = { to: "task"; taskId: string } | { to: "person" } | { to: "edit" };

/** One person's whole log for a day, over the Logs page, with the way to the rest of theirs. */
export function LogSheet(props: {
  user: DayPerson["user"];
  log: LogView;
  /** "Today", "Wed 30 Dec". */
  day: string;
  isYou: boolean;
  /** Yours, and today isn't over. */
  canEdit: boolean;
  /** Opened from all of their logs, so there's no way there from here. */
  isOnTheirPage?: boolean;
  /** false: the tasks on it are only named (whoever runs Cadence has no task pages). */
  opensTasks?: boolean;
  onNext: (next: LogNext) => void;
  onClose: () => void;
}): JSX.Element {
  return (
    <Sheet onClose={props.onClose}>
      <Body {...props} />
    </Sheet>
  );
}

function Body({
  user,
  log,
  day,
  isYou,
  canEdit,
  isOnTheirPage = false,
  opensTasks = true,
  onNext,
}: Parameters<typeof LogSheet>[0]): JSX.Element {
  const insets = useSafeAreaInsets();
  const { close } = useSheet();
  const go = (next: LogNext) => {
    onNext(next);
    close();
  };
  return (
    <View style={{ flexShrink: 1, paddingBottom: insets.bottom + 12 }}>
      <SheetHeader
        leading={<Avatar size={46} name={user.name} />}
        title={isYou ? "Your log" : user.name}
        note={day}
      />
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}>
        <LogBody
          log={log}
          isYou={isYou}
          onOpenTask={opensTasks ? (taskId) => go({ to: "task", taskId }) : undefined}
        />
      </SheetScrollView>
      <View style={{ gap: 10, paddingHorizontal: 20 }}>
        {canEdit ? <PillButton label="Edit" onPress={() => go({ to: "edit" })} /> : null}
        {isOnTheirPage ? null : (
          <PillButton
            label={isYou ? "See all your logs" : `See all ${user.name.split(" ")[0]}'s logs`}
            variant="secondary"
            onPress={() => go({ to: "person" })}
          />
        )}
      </View>
    </View>
  );
}
