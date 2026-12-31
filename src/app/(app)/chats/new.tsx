import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { CHAT_LIMITS } from "@convex/lib/constants";

import { firstName } from "@/components/board/task-lines";
import { useChatActions } from "@/components/chat/chats";
import { listNames } from "@/components/feedback/someone";
import { useIsOffline } from "@/components/offline-banner";
import { FacePicker } from "@/components/people/face-picker";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { OnlyIf } from "@/components/planning/only-if";
import { useUnsavedGuard } from "@/components/planning/use-unsaved-guard";
import { Screen } from "@/components/screen";
import { PAGE_GUTTER } from "@/components/ui/page";
import { PillButton } from "@/components/ui/pill-button";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useAnnounce } from "@/lib/use-announce";
import { useSignedInUser } from "@/lib/use-current-user";

type Values = { name: string; people: readonly Id<"users">[] };
const EMPTY: Values = { name: "", people: [] };

/** A new group: its name, and who is in it with you. For whoever can manage people. */
export default function NewGroupScreen(): JSX.Element {
  return (
    <OnlyIf area="people" level="manage">
      <NewGroup />
    </OnlyIf>
  );
}

function NewGroup(): JSX.Element {
  const router = useRouter();
  const toast = useToast();
  const c = usePageColors();
  const me = useSignedInUser();
  const { make } = useChatActions();
  const others = (useQuery(api.users.list) ?? []).filter(
    (user) => user.isActive && user._id !== me._id
  );
  const [values, setValues] = useState(EMPTY);
  const [isSaving, setIsSaving] = useState(false);
  const isOffline = useIsOffline();
  const [error, setError] = useState<string | null>(null);
  useAnnounce(error);
  const guard = useUnsavedGuard(EMPTY, values);
  const { name, people } = values;
  const names = others
    .filter((user) => people.includes(user._id))
    .map((user) => firstName(user.name));

  async function save() {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    if (name.trim() === "") {
      setError("Give the group a name.");
      return;
    }
    if (people.length === 0) {
      setError("Choose who is in it.");
      return;
    }
    setError(null);
    setIsSaving(true);
    guard.markSaving();
    try {
      const chatId = await make({ name, people: [...people] });
      toast("Group made");
      router.replace({ pathname: "/chats/[chatId]", params: { chatId } });
    } catch (e) {
      setError(getErrorMessage(e));
      setIsSaving(false);
      guard.markFailed();
    }
  }

  return (
    <Screen
      isForm
      title="New group"
      footer={
        <View className="gap-3">
          <FormError message={error} />
          <PillButton
            label="Make group"
            isLoading={isSaving}
            isDisabled={isSaving}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <Field
        label="What is it called?"
        value={name}
        onChangeText={(text) => setValues({ ...values, name: text })}
        placeholder="e.g. Design"
        maxLength={CHAT_LIMITS.name}
      />
      <View style={{ gap: 14 }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.muted }}>
          {names.length === 0 ? "Who is in it with you?" : `You and ${listNames(names)}`}
        </Text>
        <FacePicker
          inset={PAGE_GUTTER}
          people={others}
          headId={me.team?.headId ?? undefined}
          selected={people}
          onToggle={(id) =>
            setValues({
              ...values,
              people: people.includes(id)
                ? people.filter((other) => other !== id)
                : [...people, id],
            })
          }
        />
      </View>
    </Screen>
  );
}
