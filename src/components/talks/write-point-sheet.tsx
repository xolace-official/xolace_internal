import { useQuery } from "convex/react";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { TALK_LIMITS } from "@convex/lib/constants";

import { Avatar } from "@/components/people/avatar";
import { Field } from "@/components/planning/field";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SelectList } from "@/components/ui/select-list";
import { SheetScrollView } from "@/components/ui/sheet";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

export type DraftPoint = { text: string; forUserId?: Id<"users"> };

/** The people a point can be for, everyone first. */
export function usePointPeople(): {
  value: Id<"users"> | "everyone";
  label: string;
  leading: JSX.Element;
}[] {
  const users = useQuery(api.users.list) ?? [];
  return [
    {
      value: "everyone",
      label: "Everyone",
      leading: <Avatar size={36} symbol={symbols.people} />,
    },
    ...users
      .filter((user) => user.isActive)
      .map((user) => ({
        value: user._id,
        label: user.name,
        leading: <Avatar size={36} name={user.name} />,
      })),
  ];
}

/** One thing you talked about: what it was, and who it's for (everyone, until you say). */
export function WritePointSheet({
  initial,
  saveLabel,
  onSave,
  onClose,
}: {
  initial?: DraftPoint;
  saveLabel: string;
  onSave: (point: DraftPoint) => Promise<void>;
  onClose: () => void;
}): JSX.Element {
  const c = usePageColors();
  const people = usePointPeople();
  const [text, setText] = useState(initial?.text ?? "");
  const [forWho, setForWho] = useState<Id<"users"> | "everyone">(initial?.forUserId ?? "everyone");
  return (
    <SaveSheet
      title="What did you talk about?"
      saveLabel={saveLabel}
      // Always a real button here: an empty one says what is missing.
      isChanged
      problem={text.trim() === "" ? "Write down what it was." : null}
      onSave={() =>
        onSave({ text: text.trim(), forUserId: forWho === "everyone" ? undefined : forWho })
      }
      onClose={onClose}
    >
      <SheetScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 12,
          gap: 20,
        }}
      >
        <Field
          label="In a few words"
          value={text}
          onChangeText={setText}
          placeholder="e.g. Who pays for hosting?"
          maxLength={TALK_LIMITS.point}
          multiline
          autoFocus={initial === undefined}
        />
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.muted }}>
            Who is it for?
          </Text>
          <SelectList
            label="Who is it for?"
            options={people}
            selected={[forWho]}
            onPick={setForWho}
          />
        </View>
      </SheetScrollView>
    </SaveSheet>
  );
}
