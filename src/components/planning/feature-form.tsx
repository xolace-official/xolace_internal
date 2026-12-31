import { useState, type JSX } from "react";
import { View } from "react-native";

import { toDateOnly } from "@convex/lib/dates";

import { useIsOffline } from "@/components/offline-banner";
import { Screen } from "@/components/screen";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";

import { PillButton } from "@/components/ui/pill-button";

import { DateField } from "./date-field";
import { Field } from "./field";
import { FormError } from "./form-error";
import { useUnsavedGuard } from "./use-unsaved-guard";

export type FeatureFormValues = {
  title: string;
  description: string;
  expectedResult: string;
  sourceNote: string;
  deadline: string; // "YYYY-MM-DD"
};

export const EMPTY_FEATURE: FeatureFormValues = {
  title: "",
  description: "",
  expectedResult: "",
  sourceNote: "",
  deadline: "",
};

/** Create/edit form for a feature (admin). The server re-checks every rule. */
export function FeatureForm({
  title,
  initial,
  submitLabel,
  onSubmit,
}: {
  title: string;
  initial: FeatureFormValues;
  submitLabel: string;
  onSubmit: (values: FeatureFormValues) => Promise<void>;
}): JSX.Element {
  const [values, setValues] = useState(initial);
  const today = toDateOnly(useNow());
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const guard = useUnsavedGuard(initial, values);
  const isOffline = useIsOffline();
  const set = (field: keyof FeatureFormValues) => (text: string) =>
    setValues((v) => ({ ...v, [field]: text }));

  async function submit() {
    if (
      values.title.trim() === "" ||
      values.description.trim() === "" ||
      values.expectedResult.trim() === ""
    ) {
      setError("Add its name, what it is and when it's done.");
      return;
    }
    if (values.deadline === "") {
      setError("Pick the feature's deadline.");
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSubmitting(true);
    guard.markSaving();
    try {
      await onSubmit(values);
    } catch (e) {
      setError(getErrorMessage(e));
      guard.markFailed();
    } finally {
      // Also after a save, in case the screen stays open (nothing to go back to).
      setIsSubmitting(false);
    }
  }

  return (
    <Screen
      isForm
      title={title}
      footer={
        // The error sits right above the button, where the eye is after tapping it.
        <View className="gap-3">
          <FormError message={error} />
          <PillButton label={submitLabel} onPress={submit} isLoading={isSubmitting} />
        </View>
      }
    >
      <Field
        label="Name"
        value={values.title}
        onChangeText={set("title")}
        placeholder="e.g. Onboarding flow"
      />
      <Field
        label="What is it?"
        value={values.description}
        onChangeText={set("description")}
        placeholder="In a sentence or two"
        multiline
      />
      <Field
        label="Done when"
        value={values.expectedResult}
        onChangeText={set("expectedResult")}
        placeholder="What does finished look like?"
        multiline
      />
      <DateField
        label="Deadline"
        value={values.deadline}
        onChange={set("deadline")}
        minimumDate={today}
        hint="Every task's deadline must be on or before it."
      />
      <Field
        label="Agreed at (optional)"
        value={values.sourceNote}
        onChangeText={set("sourceNote")}
        placeholder="e.g. Weekly sync, 3 Nov"
      />
    </Screen>
  );
}
