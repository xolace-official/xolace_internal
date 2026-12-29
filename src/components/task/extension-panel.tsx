import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import type { Id } from "@convex/_generated/dataModel";
import { longDay, shortDay } from "@convex/lib/dates";

import { Field } from "@/components/planning/field";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PillButton, PillRow } from "@/components/ui/pill-button";
import { fonts, usePageColors } from "@/components/ui/theme";
import { EXTENSION_TYPE_LABELS } from "@/constants/labels";

import { waitingFor } from "./deciders";
import {
  extensionVerdict,
  useExtensionDecision,
  type ExtensionRequest,
} from "./use-extension-decision";
import type { TaskExtensions } from "./use-task-state";

/**
 * A request for more time that's waiting for a decision, as a plain card at the top of
 * the task: the date asked for, the type, the reason, what approving would do (count as late, move
 * the feature) and who decides. The decider answers right here: Approve (an optional note) or
 * Decline (a reason, which the owner reads); whoever asked can withdraw it. Key it by the
 * request's id, so a new request starts clean.
 */
export function ExtensionPanel({
  data,
  pending,
  featureDeadline,
  windowHours,
  now,
  myId,
  alreadyLate,
  approveBlock,
}: {
  data: TaskExtensions;
  /** The request waiting for a decision. */
  pending: ExtensionRequest;
  featureDeadline: number;
  windowHours: number;
  now: number;
  /** The signed-in user: whoever asked can withdraw the request. */
  myId: Id<"users">;
  /** The task already counts as late (that never goes back). */
  alreadyLate: boolean;
  /** Why it can only be declined now (the server refuses approving), or null. */
  approveBlock: string | null;
}): JSX.Element {
  const c = usePageColors();
  const decision = useExtensionDecision({ pending, featureDeadline, windowHours, myId, now });
  const { late, isAsker, movesFeature, who, until, mode, setMode, note, setNote, busy, error } =
    decision;

  const [isAsking, setIsAsking] = useState(false);
  const ink = c.text;
  const line = { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: ink };
  const errorLine =
    error !== null ? (
      <Text accessibilityRole="alert" style={{ ...line, fontFamily: fonts.bold, color: c.danger }}>
        {error}
      </Text>
    ) : null;

  return (
    <View
      style={{
        gap: 12,
        borderRadius: 20,
        borderCurve: "continuous",
        backgroundColor: c.panel,
        padding: 18,
      }}
    >
      <View
        accessible
        accessibilityLabel={`${who} asked for more time, until ${longDay(pending.requestedDeadline)}. ${EXTENSION_TYPE_LABELS[pending.type]}. Reason: ${pending.reason}`}
        style={{ gap: 6 }}
      >
        <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.muted }}>
          More time asked for
        </Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: ink }}>
          Until {until}
        </Text>
        <Text style={line}>
          {who} asked, {shortDay(pending.requestedAt, now)}. {EXTENSION_TYPE_LABELS[pending.type]}
        </Text>
        <Text
          selectable
          style={{ ...line, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 }}
        >
          “{pending.reason}”
        </Text>
      </View>

      <View style={{ gap: 4 }}>
        <Text style={line}>{extensionVerdict(alreadyLate, late)}</Text>
        {movesFeature ? (
          <Text style={line}>
            It&apos;s past the feature&apos;s deadline ({shortDay(featureDeadline, now)}), so
            approving moves the feature too.
          </Text>
        ) : null}
      </View>

      {!data.canDecide ? (
        <View style={{ gap: 10 }}>
          <Text style={{ ...line, fontFamily: fonts.semibold }}>{waitingFor(data.decider)}</Text>
          {errorLine}
          {isAsker ? (
            <PillButton
              label="Take it back"
              variant="secondary"
              isLoading={busy}
              onPress={() => setIsAsking(true)}
            />
          ) : null}
          {isAsking ? (
            <ConfirmDialog
              action={{
                key: "withdraw",
                label: "Take it back",
                confirm: {
                  title: "Take it back?",
                  message: "The deadline stays as it is. You can ask again later.",
                  label: "Take it back",
                },
                run: async () => decision.withdraw(),
              }}
              onClose={() => setIsAsking(false)}
            />
          ) : null}
        </View>
      ) : mode === null ? (
        <View style={{ gap: 10 }}>
          {approveBlock !== null ? (
            <Text style={{ ...line, fontFamily: fonts.semibold }}>{approveBlock}</Text>
          ) : null}
          {approveBlock !== null ? (
            <PillButton label="Decline" variant="secondary" onPress={() => setMode("decline")} />
          ) : (
            <PillRow>
              <PillButton label="Decline" variant="secondary" onPress={() => setMode("decline")} />
              <PillButton label="Approve" onPress={() => setMode("approve")} />
            </PillRow>
          )}
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: fonts.extraBold, fontSize: 16, color: ink }}>
            {mode === "approve" ? `Move it to ${until}?` : `Tell ${who} why not`}
          </Text>
          {errorLine}
          <Field
            label={mode === "approve" ? "Note (optional)" : "Your reason"}
            value={note}
            onChangeText={setNote}
            placeholder={mode === "approve" ? "Anything to add" : "e.g. The launch date is fixed"}
            multiline
            maxLength={1000}
            autoFocus={mode === "decline"}
          />
          <PillRow>
            <PillButton
              label="Cancel"
              variant="secondary"
              isDisabled={busy}
              onPress={decision.cancel}
            />
            <PillButton
              label={mode === "approve" ? "Approve" : "Decline"}
              isLoading={busy}
              onPress={() => decision.send(mode === "approve")}
            />
          </PillRow>
        </View>
      )}
    </View>
  );
}
