import { useMutation } from "convex/react";
import { useState, type JSX } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { Avatar } from "@/components/people/avatar";
import { Note } from "@/components/ui/note";
import { SelectList } from "@/components/ui/select-list";
import { SheetScrollView } from "@/components/ui/sheet";
import { SaveSheet, WarningNote } from "@/components/ui/save-sheet";
import { useToast } from "@/components/ui/toast";

import {
  clock,
  firstName,
  hoursLabel,
  LATE_WINDOW_HOURS,
  RULE_QUESTIONS,
  TIME_RULES,
  type Person,
  type Reviewer,
  type TimeKey,
} from "./rules";
import { HourPicker } from "./hour-picker";

/** The morning summary's or the daily log reminder's time, on the hour (HourPicker). */
export function TimeRuleSheet({
  settingKey,
  value,
  zone,
  onClose,
}: {
  settingKey: TimeKey;
  /** The saved "HH:mm". */
  value: string;
  /** The team's time zone, as zoneLabel shows it. */
  zone: string;
  onClose: () => void;
}): JSX.Element {
  const setRule = useMutation(api.settings.set);
  const toast = useToast();
  // Times are whole hours; one saved with minutes (before that rule) starts at its hour.
  const [draft, setDraft] = useState(() => `${value.slice(0, 2)}:00`);
  const { title, note } = TIME_RULES[settingKey];
  return (
    <SaveSheet
      title={title}
      note={note}
      isChanged={draft !== value}
      saveLabel={`Save ${clock(draft)}`}
      onSave={async () => {
        await setRule({ key: settingKey, value: draft });
        toast(`Saved: ${clock(draft)}`);
      }}
      onClose={onClose}
      footer={<Note>Team time, {zone}. The same for everyone.</Note>}
    >
      <HourPicker value={draft} onChange={setDraft} label={`${title} time`} />
    </SaveSheet>
  );
}

/** Who verifies admins' tasks: the active team as a list to pick from. */
export function ReviewerSheet({
  current,
  people,
  myId,
  onClose,
}: {
  current: Reviewer;
  people: readonly Person[];
  myId: Id<"users">;
  onClose: () => void;
}): JSX.Element {
  const setRule = useMutation(api.settings.set);
  const toast = useToast();
  const currentId = current.kind === "person" ? current.person._id : undefined;
  const [chosenId, setChosenId] = useState(currentId);
  const active = people.filter((p) => p.isActive);
  const chosen = active.find((p) => p._id === chosenId);

  return (
    <SaveSheet
      title={RULE_QUESTIONS.reviewer}
      note="They check the tasks an admin owns, so nobody approves their own."
      isChanged={chosen !== undefined && chosen._id !== currentId}
      onSave={async () => {
        if (chosen === undefined) return;
        await setRule({
          key: "adminTaskReviewer",
          value: { email: chosen.email, userId: chosen._id },
        });
        toast(`${firstName(chosen.name)} now checks admins' work`);
      }}
      onClose={onClose}
      footer={
        chosen?.role === "admin" ? (
          <WarningNote
            text={`${firstName(chosen.name)} is an admin too: for their own tasks, the other admins would decide instead. Someone who isn't an admin keeps every check independent.`}
          />
        ) : undefined
      }
    >
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8 }}>
        <SelectList
          label={RULE_QUESTIONS.reviewer}
          options={active.map((person) => ({
            value: person._id,
            label: person._id === myId ? `${person.name} (you)` : person.name,
            description: [person.title, person.role === "admin" ? "admin" : ""]
              .filter(Boolean)
              .join(", "),
            leading: <Avatar size={40} name={person.name} />,
          }))}
          selected={chosenId === undefined ? [] : [chosenId]}
          onPick={setChosenId}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}

/** How close to a deadline an extension request has to be to count as late. */
export function LateWindowSheet({
  value,
  onClose,
}: {
  /** The saved number of hours. */
  value: number;
  onClose: () => void;
}): JSX.Element {
  const setRule = useMutation(api.settings.set);
  const toast = useToast();
  const [draft, setDraft] = useState(value);
  // A value set some other way (e.g. 36) stays on the list, so it shows as chosen.
  const choices = (LATE_WINDOW_HOURS as readonly number[]).includes(value)
    ? [...LATE_WINDOW_HOURS]
    : [...LATE_WINDOW_HOURS, value].sort((a, b) => a - b);

  return (
    <SaveSheet
      title={RULE_QUESTIONS.lateWindow}
      note="Asked for this close to the deadline, it counts as late even when it's approved. So does any request that isn't because the work itself changed."
      isChanged={draft !== value}
      onSave={async () => {
        await setRule({ key: "extensionLateWindowHours", value: draft });
        toast(`Saved: ${hoursLabel(draft)}`);
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8 }}>
        <SelectList
          label={RULE_QUESTIONS.lateWindow}
          options={choices.map((hours) => ({
            value: String(hours),
            label: `Less than ${hoursLabel(hours)} before`,
          }))}
          selected={[String(draft)]}
          onPick={(hours) => setDraft(Number(hours))}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
