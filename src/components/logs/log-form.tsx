import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { DAILY_LOG_LIMITS } from "@convex/lib/constants";
import type { TaskStatus } from "@convex/lib/validators";

import { useIsOffline } from "@/components/offline-banner";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { MultiPicker } from "@/components/planning/option-picker";
import { useUnsavedGuard } from "@/components/planning/use-unsaved-guard";
import { Screen } from "@/components/screen";
import { PillButton } from "@/components/ui/pill-button";
import { fonts, usePageColors } from "@/components/ui/theme";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { TASK_STATUS_LABELS } from "@/constants/labels";
import { getErrorMessage } from "@/lib/errors";

export type LogFormValues = {
  done: string;
  next: string;
  blockers: string;
  taskIds: string[];
};

export type LinkableTask = {
  _id: string;
  title: string;
  status: TaskStatus;
  /** Whose it is, when it isn't yours (you review its code). */
  ownerName?: string;
};

/**
 * Today's log (a form modal: a sheet on the phone, a dialog on the website). On a weekday: what
 * you did (required), what's next, what's in the way, and the tasks it was about. At the weekend:
 * one line. The server re-checks every rule, including that the day hasn't ended.
 */
export function LogForm({
  initial,
  isWeekend,
  isEdit: wasEdit,
  tasks,
  onSubmit,
  onSaved,
}: {
  initial: LogFormValues;
  isWeekend: boolean;
  isEdit: boolean;
  /** The tasks you can link (your open ones, those you review, and any already linked). */
  tasks: LinkableTask[];
  /** Saves; throws to show why it couldn't. */
  onSubmit: (values: LogFormValues) => Promise<void>;
  /** Once it's saved (close the form). */
  onSaved: () => void;
}): JSX.Element {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isOffline = useIsOffline();
  const c = usePageColors();
  // Whether it opened on a log already written: saving a new one mustn't relabel the form mid-way.
  const [isEdit] = useState(wasEdit);
  const guard = useUnsavedGuard(initial, values);
  const set = (field: "done" | "next" | "blockers") => (text: string) =>
    setValues((v) => ({ ...v, [field]: text }));

  async function save() {
    if (isSaving) return;
    if (values.done.trim() === "") {
      setError(isWeekend ? "Write your line first." : "Say what you did today.");
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSaving(true);
    guard.markSaving();
    try {
      await onSubmit(values);
      onSaved();
    } catch (e) {
      setError(getErrorMessage(e));
      guard.markFailed();
      setIsSaving(false);
    }
  }

  const title = isWeekend ? "Weekend line" : isEdit ? "Edit today's log" : "Today's log";
  const label = isEdit ? "Save changes" : isWeekend ? "Save line" : "Save log";

  return (
    <>
      <Screen
        isForm
        title={title}
        footer={
          <View className="gap-3">
            <FormError message={error} />
            <PillButton label={label} isLoading={isSaving} onPress={() => void save()} />
          </View>
        }
      >
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: c.muted }}>
          {isWeekend
            ? "Weekends are optional: one line if you did something worth noting. It never counts as missed."
            : "You can change it until midnight (GMT). After that the day is locked, and a weekday with no log counts as missed."}
        </Text>
        {isWeekend ? (
          <Field
            label="Your line"
            value={values.done}
            onChangeText={set("done")}
            placeholder="e.g. Read through the partner's API docs"
            maxLength={DAILY_LOG_LIMITS.weekendLine}
          />
        ) : (
          <>
            <Field
              label="What did you do today?"
              value={values.done}
              onChangeText={set("done")}
              placeholder="e.g. Finished the sign-up screen"
              multiline
              maxLength={DAILY_LOG_LIMITS.done}
            />
            <Field
              label="What's next?"
              value={values.next}
              onChangeText={set("next")}
              placeholder="e.g. Test expired codes"
              multiline
              maxLength={DAILY_LOG_LIMITS.next}
            />
            <Field
              label="Anything in your way?"
              value={values.blockers}
              onChangeText={set("blockers")}
              placeholder="Leave it empty if nothing is"
              multiline
              maxLength={DAILY_LOG_LIMITS.blockers}
            />
            <MultiPicker
              label="Tasks it was about"
              value={values.taskIds}
              options={tasks.map((task) => ({
                value: task._id,
                label: task.title,
                description: [task.ownerName, TASK_STATUS_LABELS[task.status]]
                  .filter(Boolean)
                  .join(", "),
              }))}
              onChange={(taskIds) => setValues((v) => ({ ...v, taskIds }))}
              placeholder="Choose tasks (optional)"
              emptyMessage="You have no open tasks to link."
            />
          </>
        )}
      </Screen>
    </>
  );
}
