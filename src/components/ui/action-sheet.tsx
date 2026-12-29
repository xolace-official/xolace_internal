import { useEffect, useRef, useState, type JSX, type ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormError } from "@/components/planning/form-error";

import { ConfirmDialog } from "./confirm-dialog";
import { ListRow } from "./list-row";
import { fonts, usePageColors } from "./theme";
import { Sheet, SheetScrollView, useSheet } from "./sheet";
import { SheetHeader } from "./sheet-header";
import { Sym } from "./sym";
import { useSheetActions, type SheetAction } from "./use-sheet-actions";

export type { SheetAction } from "./use-sheet-actions";

type ActionSheetProps = {
  title: string;
  subtitle?: string;
  /** Shown under the title while the actions are listed (e.g. an invite's code). */
  detail?: ReactNode;
  actions: readonly SheetAction[];
  onClose: () => void;
};

/**
 * A sheet of actions on one thing (e.g. an invite): a Sheet (rises over the blurred page, swipe
 * down to close) with a list of actions. One that needs an "are you sure?" closes the sheet and asks
 * in a pop-up. Mount it to open it.
 */
export function ActionSheet({ onClose, ...props }: ActionSheetProps): JSX.Element | null {
  const [card, setCard] = useState<"sheet" | "none" | SheetAction>("sheet");
  // The action to ask about once the sheet has gone.
  const next = useRef<SheetAction | null>(null);
  // One card on the screen at a time, with a breath between them: iOS won't open a card in the same
  // moment another one closes.
  const show = (after: "sheet" | SheetAction) => {
    setCard("none");
    setTimeout(() => setCard(after), 60);
  };
  if (card === "none") return null;
  if (card !== "sheet") {
    return (
      <ConfirmDialog
        action={card}
        // Done, and there's more to do here (a new code to share): back to the sheet.
        onClose={(isDone) => (isDone && card.stayOpen === true ? show("sheet") : onClose())}
      />
    );
  }
  return (
    <Sheet
      onClose={() => {
        const action = next.current;
        next.current = null;
        if (action === null) onClose();
        else show(action);
      }}
    >
      <ActionSheetBody
        {...props}
        onAsk={(action) => {
          next.current = action;
        }}
      />
    </Sheet>
  );
}

function ActionSheetBody({
  title,
  subtitle,
  detail,
  actions,
  onAsk,
}: Omit<ActionSheetProps, "onClose"> & { onAsk: (action: SheetAction) => void }): JSX.Element {
  const insets = useSafeAreaInsets();
  const c = usePageColors();
  const sheet = useSheet();
  const { busy, locked, error, run, close } = useSheetActions(sheet.close);
  const choose = (action: SheetAction) => {
    if (action.confirm === undefined) {
      void run(action);
      return;
    }
    onAsk(action);
    sheet.close();
  };
  const { setLocked } = sheet;

  // No swiping it away while an action is saving.
  useEffect(() => setLocked(locked), [locked, setLocked]);

  return (
    <View style={{ flexShrink: 1, paddingBottom: insets.bottom + 12 }}>
      <SheetHeader title={title} note={subtitle} isBusy={locked} onClose={close} />
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20 }}>
        {detail}
        {error !== null ? (
          <View style={{ paddingTop: 10 }}>
            <FormError message={error} />
          </View>
        ) : null}
        {actions.map((action, i) => {
          const color = action.destructive === true ? c.danger : c.text;
          return (
            <ListRow
              key={action.key}
              leading={
                action.symbol === undefined ? null : (
                  <Sym symbol={action.symbol} size={24} color={color} />
                )
              }
              leadingWidth={28}
              accessibilityLabel={action.label}
              accessibilityHint={action.description}
              isFirst={i === 0}
              minHeight={62}
              onPress={busy ? undefined : () => choose(action)}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color }}>
                  {action.label}
                </Text>
                {action.description !== undefined ? (
                  <Text
                    style={{
                      fontFamily: fonts.medium,
                      fontSize: 14,
                      lineHeight: 19,
                      color: c.muted,
                    }}
                  >
                    {action.description}
                  </Text>
                ) : null}
              </View>
            </ListRow>
          );
        })}
      </SheetScrollView>
    </View>
  );
}
