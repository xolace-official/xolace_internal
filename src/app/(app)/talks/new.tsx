import { useMutation, useQuery } from "convex/react";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { TALK_LIMITS } from "@convex/lib/constants";
import { toDateOnly } from "@convex/lib/dates";

import { Avatar } from "@/components/people/avatar";
import { DateField } from "@/components/planning/date-field";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { MultiPicker } from "@/components/planning/option-picker";
import { useIsOffline } from "@/components/offline-banner";
import { useUnsavedGuard } from "@/components/planning/use-unsaved-guard";
import { Screen } from "@/components/screen";
import {
  usePointPeople,
  WritePointSheet,
  type DraftPoint,
} from "@/components/talks/write-point-sheet";
import { ListRow } from "@/components/ui/list-row";
import { PillButton } from "@/components/ui/pill-button";
import { Section } from "@/components/ui/section";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";

type Values = { title: string; date: string; points: DraftPoint[]; again: Id<"talkPoints">[] };

/**
 * Write down a talk: what it was, when, each thing you talked about (who it's for), and anything
 * still not done from before that came up again.
 */
export default function NewTalkScreen(): JSX.Element {
  const router = useRouter();
  const toast = useToast();
  const c = usePageColors();
  const today = toDateOnly(useNow());
  const create = useMutation(api.talks.create);
  const open = useQuery(api.talks.home)?.points ?? [];
  const people = usePointPeople();
  const [initial] = useState<Values>({ title: "", date: today, points: [], again: [] });
  const [values, setValues] = useState(initial);
  // The point being written: a new one, or the one at this place.
  const [writing, setWriting] = useState<"new" | number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const guard = useUnsavedGuard(initial, values);
  const isOffline = useIsOffline();
  // One settled since it was chosen isn't waiting any more, and has no row to untick.
  const again = values.again.filter((id) => open.some((point) => point._id === id));

  async function save() {
    if (values.title.trim() === "") {
      setError("Say what it was, e.g. Monday meeting.");
      return;
    }
    if (values.points.length + again.length === 0) {
      setError("Add at least one thing you talked about.");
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
      const talkId = await create({ ...values, again });
      toast("Talk saved");
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: "/talks/[talkId]", params: { talkId } });
    } catch (e) {
      setError(getErrorMessage(e));
      guard.markFailed();
    } finally {
      setIsSaving(false);
    }
  }

  const forWhom = (point: DraftPoint) =>
    people.find((person) => person.value === (point.forUserId ?? "everyone"))?.label ?? "…";

  return (
    <Screen
      isForm
      title="New talk"
      footer={
        <View className="gap-3">
          <FormError message={error} />
          <PillButton label="Save" isLoading={isSaving} onPress={() => void save()} />
        </View>
      }
    >
      <Field
        label="What was it?"
        value={values.title}
        onChangeText={(title) => setValues((v) => ({ ...v, title }))}
        placeholder="e.g. Monday meeting"
        maxLength={TALK_LIMITS.title}
      />
      <DateField
        label="When?"
        value={values.date}
        onChange={(date) => setValues((v) => ({ ...v, date }))}
        maximumDate={today}
      />
      <Section title="What did you talk about?">
        <View>
          {values.points.map((point, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <ListRow
                  leading={
                    point.forUserId === undefined ? (
                      <Avatar size={46} symbol={symbols.people} />
                    ) : (
                      <Avatar size={46} name={forWhom(point)} />
                    )
                  }
                  leadingWidth={46}
                  accessibilityLabel={`${point.text}, for ${forWhom(point)}`}
                  accessibilityHint="Changes it"
                  isFirst={i === 0}
                  onPress={() => setWriting(i)}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      numberOfLines={2}
                      style={{
                        fontFamily: fonts.semibold,
                        fontSize: 17,
                        lineHeight: 22,
                        color: c.text,
                      }}
                    >
                      {point.text}
                    </Text>
                    <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
                      For{" "}
                      {forWhom(point).toLowerCase() === "everyone" ? "everyone" : forWhom(point)}
                    </Text>
                  </View>
                </ListRow>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${point.text}`}
                onPress={() =>
                  setValues((v) => ({ ...v, points: v.points.filter((_, at) => at !== i) }))
                }
                className="active:opacity-50"
                style={{
                  width: 44,
                  height: 44,
                  marginRight: -12,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Sym symbol={symbols.close} size={15} color={c.muted} weight="semibold" />
              </Pressable>
            </View>
          ))}
          <View style={{ marginTop: 10 }}>
            <PillButton
              label={values.points.length === 0 ? "Add the first thing" : "Add another"}
              variant="secondary"
              onPress={() => setWriting("new")}
            />
          </View>
        </View>
      </Section>
      {open.length > 0 ? (
        <MultiPicker
          label="Did anything from before come up again?"
          value={again}
          options={open.map((point) => ({ value: point._id, label: point.text }))}
          onChange={(chosen) => setValues((v) => ({ ...v, again: chosen }))}
          placeholder="Choose (optional)"
        />
      ) : null}
      {writing !== null ? (
        <WritePointSheet
          initial={writing === "new" ? undefined : values.points[writing]}
          saveLabel={writing === "new" ? "Add" : "Save"}
          onSave={async (point) =>
            setValues((v) => ({
              ...v,
              points:
                writing === "new"
                  ? [...v.points, point]
                  : v.points.map((old, at) => (at === writing ? point : old)),
            }))
          }
          onClose={() => setWriting(null)}
        />
      ) : null}
    </Screen>
  );
}
