import { useMutation } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import { TEAM_LIMITS } from "@convex/lib/constants";

import { useIsOffline } from "@/components/offline-banner";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { useUnsavedGuard } from "@/components/planning/use-unsaved-guard";
import { Screen } from "@/components/screen";
import { HeadFields, headProblem } from "@/components/teams/head-fields";
import { SuperAdminOnly } from "@/components/teams/super-admin-only";
import { PillButton } from "@/components/ui/pill-button";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";

const EMPTY = { name: "", headName: "", headEmail: "" };

/** A new team: its name, and who leads it. They get an email to do the rest. */
export default function NewTeamScreen(): JSX.Element {
  return (
    <SuperAdminOnly>
      <NewTeam />
    </SuperAdminOnly>
  );
}

function NewTeam(): JSX.Element {
  const router = useRouter();
  const toast = useToast();
  const create = useMutation(api.teams.create);
  const isOffline = useIsOffline();
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const guard = useUnsavedGuard(EMPTY, values);
  const { name, headName, headEmail } = values;

  async function save() {
    const problem =
      name.trim() === "" ? "Enter the team's name." : headProblem(headName, headEmail);
    if (problem !== null || isOffline) {
      setError(problem ?? OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSaving(true);
    guard.markSaving();
    try {
      await create(values);
      toast("Team created");
      if (router.canGoBack()) router.back();
      else router.replace("/settings/teams");
    } catch (e) {
      setError(getErrorMessage(e));
      guard.markFailed();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Screen
      isForm
      title="New team"
      subtitle="Just these three. The head fills in the rest."
      footer={
        <View style={{ gap: 12 }}>
          <FormError message={error} />
          <PillButton
            label="Create and email the head"
            isLoading={isSaving}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <Field
        label="Team name"
        value={name}
        onChangeText={(text) => setValues((v) => ({ ...v, name: text }))}
        placeholder="e.g. Acacia Foods"
        autoCapitalize="words"
        maxLength={TEAM_LIMITS.name}
      />
      <HeadFields
        name={headName}
        email={headEmail}
        hint="They become the first person in the team."
        onChange={(part) => setValues((v) => ({ ...v, ...part }))}
      />
    </Screen>
  );
}
