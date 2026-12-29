import { useMutation } from "convex/react";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { endOfDayGmt, shortDay, toDateOnly } from "@convex/lib/dates";
import { isLateExtension } from "@convex/lib/lateRule";
import type { ExtensionType } from "@convex/lib/validators";

import { DateField } from "@/components/planning/date-field";
import { Field, FieldFrame } from "@/components/planning/field";
import { SelectList } from "@/components/ui/select-list";
import { useToast } from "@/components/ui/toast";
import { SaveSheet, WarningNote } from "@/components/ui/save-sheet";
import { SheetScrollView } from "@/components/ui/sheet";
import { fonts, usePageColors } from "@/components/ui/theme";
import { hoursLabel } from "@/components/team-rules/rules";
import { useNow } from "@/lib/use-now";

const TYPES: { value: ExtensionType; label: string; description: string }[] = [
  {
    value: "scope_change",
    label: "The work grew",
    description: "As the team agreed.",
  },
  {
    value: "other",
    label: "Something else",
    description: "Illness, a slip, waiting on someone.",
  },
];

/**
 * The owner asking for a later deadline: the new date, the type and why. It says up front
 * whether approving it would count the task as late (convex/lib/lateRule.ts) and whether the
 * date is past the feature's deadline (approving moves the feature too). Admins decide, or the
 * admin task reviewer when an admin owns the task.
 */
export function ExtensionSheet({
  taskId,
  deadline,
  featureDeadline,
  windowHours,
  decidedBy,
  alreadyLate,
  onClose,
}: {
  taskId: Id<"tasks">;
  /** The task's current deadline. */
  deadline: number;
  featureDeadline: number;
  /** Team rules' late window, in hours. */
  windowHours: number;
  /** Who decides, as a sentence: "An admin decides." */
  decidedBy: string;
  /** The task already counts as late (that never goes back). */
  alreadyLate: boolean;
  onClose: () => void;
}): JSX.Element {
  const c = usePageColors();
  const now = useNow();
  const request = useMutation(api.extensions.request);
  const toast = useToast();
  const [date, setDate] = useState("");
  const [type, setType] = useState<ExtensionType>("scope_change");
  const [reason, setReason] = useState("");

  // The day after the current deadline, or today if that's already gone.
  const earliest = toDateOnly(Math.max(deadline + 1, now));
  const picked = date === "" ? null : endOfDayGmt(date);
  const late = isLateExtension({ type, requestedAt: now, currentDeadline: deadline, windowHours });
  const pastFeature = picked !== null && picked > featureDeadline;

  return (
    <SaveSheet
      title="Ask for more time"
      note={`Due ${shortDay(deadline, now)} now. ${decidedBy} The original date stays on record.`}
      isChanged={date !== "" || reason.trim() !== ""}
      problem={
        date === "" ? "Pick the new date." : reason.trim() === "" ? "Say why you need it." : null
      }
      saveLabel="Send request"
      onSave={async () => {
        await request({ taskId, newDeadline: date, type, reason });
        toast("Request sent");
      }}
      onClose={onClose}
      footer={
        <View style={{ gap: 8 }}>
          {alreadyLate ? (
            <Text
              style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: c.muted }}
            >
              The task already counts as late; another extension doesn&apos;t change that.
            </Text>
          ) : late ? (
            <WarningNote
              text={
                type === "other"
                  ? "If it's approved, the task counts as late: only work that grew keeps it on time."
                  : `If it's approved, the task counts as late: it's less than ${hoursLabel(windowHours)} to the deadline.`
              }
            />
          ) : (
            <Text
              style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: c.muted }}
            >
              If the work grew and you ask this early, the task stays on time.
            </Text>
          )}
          {pastFeature ? (
            <WarningNote
              text={`That's after the feature's deadline (${shortDay(featureDeadline, now)}). If it's approved, the feature moves too.`}
            />
          ) : null}
        </View>
      }
    >
      <SheetScrollView contentContainerStyle={{ gap: 18, paddingHorizontal: 20, paddingTop: 16 }}>
        <DateField
          label="New deadline"
          value={date}
          onChange={setDate}
          minimumDate={earliest}
          inline
        />

        <FieldFrame label="Why it moves" hasLine={false}>
          <SelectList label="Why it moves" options={TYPES} selected={[type]} onPick={setType} />
        </FieldFrame>
        <Field
          label="Why you need it"
          value={reason}
          onChangeText={setReason}
          placeholder="e.g. Two more screens were agreed"
          multiline
          maxLength={1000}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
