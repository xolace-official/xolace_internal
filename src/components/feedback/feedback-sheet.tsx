import { useMutation, useQuery } from "convex/react";
import Constants from "expo-constants";
import { useState, type JSX } from "react";
import { Platform, Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { MAX_FEEDBACK_PEOPLE, PROFILE_LIMITS } from "@convex/lib/constants";
import type { FeedbackKind } from "@convex/lib/validators";

import { firstName } from "@/components/board/task-lines";
import { Avatar } from "@/components/people/avatar";
import { FacePicker } from "@/components/people/face-picker";
import { Field } from "@/components/planning/field";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SelectList, type SelectOption } from "@/components/ui/select-list";
import { SheetScrollView } from "@/components/ui/sheet";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { useSignedInUser } from "@/lib/use-current-user";

import { listNames } from "./someone";

const KINDS = [
  { value: "problem", label: "Something isn't working" },
  { value: "suggestion", label: "Something could be better" },
] as const satisfies readonly { value: FeedbackKind; label: string }[];

const WORDS = {
  problem: { label: "What went wrong?", hint: "What you did, and what happened" },
  suggestion: { label: "What would make it better?", hint: "What you'd change, and why" },
} as const;

const GUTTER = 20;
type To = "cadence" | "team";
type How = "together" | "apart";
const HOW: readonly SelectOption<How>[] = [
  {
    value: "together",
    label: "Together",
    description: "One conversation. They all see it, and each other's replies.",
  },
  {
    value: "apart",
    label: "Each on their own",
    description: "A private one with each. Nobody knows who else you asked.",
  },
];

/**
 * Write feedback, and say who it's for: the people behind Cadence (the app itself), or people on the
 * team, chosen by their faces. With several, it asks whether they are in it together or each on their
 * own. Nothing is chosen to start with, so it never reaches the wrong person by mistake.
 */
export function FeedbackSheet({
  isForCadence = false,
  onSent,
  onClose,
}: {
  /** Opened from Help: it's about the app. */
  isForCadence?: boolean;
  onSent?: () => void;
  onClose: () => void;
}): JSX.Element {
  const send = useMutation(api.feedback.send);
  const users = useQuery(api.users.list);
  const me = useSignedInUser();
  const toast = useToast();
  const c = usePageColors();
  const [to, setTo] = useState<To | null>(isForCadence ? "cadence" : null);
  const [picked, setPicked] = useState<readonly Id<"users">[]>([]);
  const [how, setHow] = useState<How | null>(null);
  const [kind, setKind] = useState<FeedbackKind>("problem");
  const [text, setText] = useState("");

  const others = (users ?? []).filter((user) => user.isActive && user._id !== me._id);
  // Someone who left while this was open is no longer chosen.
  const chosen = others.filter((user) => picked.includes(user._id));
  const isSeveral = chosen.length > 1;

  const options: SelectOption<To>[] = [
    ...(others.length === 0
      ? []
      : [
          {
            value: "team" as const,
            label: "Someone on my team",
            description: "One person, or a few",
            leading: <Avatar size={40} symbol={symbols.people} />,
          },
        ]),
    {
      value: "cadence",
      label: "Cadence",
      description: "The app itself, and how it is to use",
      leading: <Avatar size={40} symbol={symbols.phone} />,
    },
  ];
  const problem =
    to === null
      ? "Choose who it's for."
      : to === "team" && chosen.length === 0
        ? "Choose who on your team."
        : to === "team" && chosen.length > MAX_FEEDBACK_PEOPLE
          ? `Choose up to ${MAX_FEEDBACK_PEOPLE} people.`
          : to === "team" && isSeveral && how === null
            ? "Choose if they see it together, or each on their own."
            : text.trim() === ""
              ? "Write a few words first."
              : null;
  const names = chosen.map((user) => firstName(user.name));
  const whoReads =
    to === "cadence"
      ? "Only you and the people behind Cadence can read it, not your team."
      : to === null || chosen.length === 0 || (isSeveral && how === null)
        ? null
        : isSeveral && how === "apart"
          ? `${chosen.length} separate conversations: ${listNames(names)} each see only their own.`
          : `Only ${listNames(["you", ...names])} can read it.`;
  const question = { fontFamily: fonts.semibold, fontSize: 14, color: c.muted } as const;

  return (
    <SaveSheet
      title="Give feedback"
      saveLabel="Send"
      isChanged
      problem={problem}
      footer={
        whoReads === null ? undefined : (
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted }}>
            {whoReads}
          </Text>
        )
      }
      onSave={async () => {
        if (to === null) return;
        await send({
          kind,
          text,
          to: to === "cadence" ? to : chosen.map((user) => user._id),
          together: isSeveral && how === "together",
          version: Constants.expoConfig?.version ?? "?",
          phone: `${Platform.OS} ${String(Platform.Version)}`,
        });
        toast(isSeveral && how === "apart" ? `Sent to ${chosen.length} people` : "Feedback sent");
        onSent?.();
      }}
      onClose={onClose}
    >
      <SheetScrollView
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingVertical: 14, gap: 22 }}
      >
        <View style={{ gap: 4 }}>
          <Text style={question}>Who is it for?</Text>
          <SelectList
            label="Who is it for?"
            options={options}
            selected={to === null ? [] : [to]}
            onPick={setTo}
          />
        </View>
        {to === "team" ? (
          <View style={{ gap: 14 }}>
            <Text style={question}>
              {/* By name: someone chosen may be out of sight along the row. */}
              {chosen.length === 0 ? "Who on your team?" : `For ${listNames(names)}`}
            </Text>
            <FacePicker
              inset={GUTTER}
              people={others}
              headId={me.team?.headId ?? undefined}
              selected={picked}
              onToggle={(id) =>
                setPicked((all) =>
                  all.includes(id) ? all.filter((other) => other !== id) : [...all, id]
                )
              }
            />
          </View>
        ) : null}
        {to === "team" && isSeveral ? (
          <View style={{ gap: 4 }}>
            <Text style={question}>How should they see it?</Text>
            <SelectList
              label="How should they see it?"
              options={HOW}
              selected={how === null ? [] : [how]}
              onPick={setHow}
            />
          </View>
        ) : null}
        <View style={{ gap: 4 }}>
          <Text style={question}>What is it about?</Text>
          <SelectList
            label="What is it about?"
            options={KINDS}
            selected={[kind]}
            onPick={setKind}
          />
        </View>
        <Field
          label={WORDS[kind].label}
          value={text}
          onChangeText={setText}
          placeholder={WORDS[kind].hint}
          maxLength={PROFILE_LIMITS.problem}
          multiline
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
