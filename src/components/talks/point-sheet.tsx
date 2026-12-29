import { useMutation } from "convex/react";
import { useEffect, useState, type JSX } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";
import { TALK_LIMITS } from "@convex/lib/constants";
import { isPointDone } from "@convex/lib/validators";

import { firstName } from "@/components/board/task-lines";
import { useIsOffline } from "@/components/offline-banner";
import { Avatar } from "@/components/people/avatar";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { LinkButton, PillButton } from "@/components/ui/pill-button";
import { LongText } from "@/components/ui/section";
import { Sheet, SheetScrollView, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { symbols } from "@/components/ui/sym";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useAnnounce } from "@/lib/use-announce";
import { useSignedInUser } from "@/lib/use-current-user";
import { useKeyboardShown } from "@/lib/use-keyboard-shown";
import { useNow } from "@/lib/use-now";

import { talkDay, type TalkPoint } from "./point-lines";

/**
 * One thing you talked about, and what to do with it: make it a task (members propose one), write
 * down what was decided, or drop it with a reason. Already decided or dropped, it shows what was
 * said and can be brought back.
 */
export function PointSheet(props: {
  point: TalkPoint;
  /** "Make it a task": the form opens once this card has closed (onClose). */
  onMakeTask: () => void;
  onClose: () => void;
}): JSX.Element {
  return (
    <Sheet onClose={props.onClose}>
      <Body point={props.point} onMakeTask={props.onMakeTask} />
    </Sheet>
  );
}

const WORDS = {
  decided: { label: "What did you decide?", hint: "e.g. We start with the cheaper one" },
  dropped: { label: "Why drop it?", hint: "e.g. Not needed any more" },
} as const;

function Body({
  point: opened,
  onMakeTask,
}: {
  point: TalkPoint;
  onMakeTask: () => void;
}): JSX.Element {
  // What it opened with: once settled, the list moves on before the card has gone.
  const [point] = useState(opened);
  const now = useNow();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  const isAdmin = useSignedInUser().role === "admin";
  const isOffline = useIsOffline();
  const toast = useToast();
  const { close, setLocked } = useSheet();
  const settle = useMutation(api.talks.settle);
  const reopen = useMutation(api.talks.reopen);
  const [mode, setMode] = useState<"decided" | "dropped" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAnnounce(error);

  // No swiping it away while it's saving (offline it can always close).
  useEffect(() => {
    setLocked(busy && !isOffline);
    return () => setLocked(false);
  }, [busy, isOffline, setLocked]);

  async function run(work: () => Promise<unknown>, done: string) {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await work();
      toast(done);
      close();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function save() {
    if (mode === null) return;
    if (note.trim() === "") {
      setError(mode === "decided" ? "Write down what you decided." : "Say why, so everyone knows.");
      return;
    }
    void run(
      () => settle({ pointId: point._id, as: mode, note }),
      mode === "decided" ? "Decision saved" : "Dropped"
    );
  }

  const canReopen = point.status === "decided" || point.status === "dropped";
  const isSettled = isPointDone(point.status);
  // Mid-sentence: "today", but "Mon 21 Dec".
  const since = talkDay(point.firstDate, now).replace(/^(Today|Yesterday)$/, (word) =>
    word.toLowerCase()
  );
  const line = canReopen
    ? `${point.status === "decided" ? "Decided" : "Dropped"}, written by ${firstName(point.settler?.name)}`
    : `${point.forUser === null ? "For everyone" : `For ${firstName(point.forUser.name)}`}. ${
        point.timesTalked > 1
          ? `Talked about ${point.timesTalked} times since ${since}`
          : `Talked about ${since}`
      }`;

  return (
    <View style={{ flexShrink: 1, paddingBottom: (keyboard ? 0 : insets.bottom) + 12 }}>
      <SheetHeader
        leading={
          <Avatar
            size={46}
            name={point.forUser?.name}
            symbol={point.forUser === null ? symbols.people : undefined}
          />
        }
        title={point.text}
        note={line}
        isBusy={busy && !isOffline}
      />
      {isSettled || mode !== null ? (
        <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 18 }}>
          {point.note !== undefined ? <LongText text={point.note} /> : null}
          {mode !== null ? (
            <Field
              label={WORDS[mode].label}
              value={note}
              onChangeText={setNote}
              placeholder={WORDS[mode].hint}
              maxLength={TALK_LIMITS.note}
              multiline
              autoFocus
            />
          ) : null}
        </SheetScrollView>
      ) : null}
      <View style={{ gap: 10, paddingHorizontal: 20 }}>
        <FormError message={error} />
        {isSettled ? (
          <>
            <PillButton label="Done" onPress={close} />
            {canReopen ? (
              <PillButton
                label="Not done after all"
                variant="secondary"
                isLoading={busy}
                onPress={() => void run(() => reopen({ pointId: point._id }), "Back on the list")}
              />
            ) : null}
          </>
        ) : mode !== null ? (
          <>
            <PillButton
              label={mode === "decided" ? "Save" : "Drop it"}
              isLoading={busy}
              onPress={save}
            />
            <PillButton
              label="Back"
              variant="secondary"
              isDisabled={busy}
              onPress={() => {
                setMode(null);
                setNote("");
                setError(null);
              }}
            />
          </>
        ) : (
          <>
            <PillButton
              label={isAdmin ? "Make it a task" : "Suggest a task"}
              onPress={() => {
                onMakeTask();
                close();
              }}
            />
            <PillButton label="We decided" variant="secondary" onPress={() => setMode("decided")} />
            <LinkButton label="Drop it" onPress={() => setMode("dropped")} />
          </>
        )}
      </View>
    </View>
  );
}
