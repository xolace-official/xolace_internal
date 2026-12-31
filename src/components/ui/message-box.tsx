import { useEffect, useState, type JSX, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import { useIsOffline } from "@/components/offline-banner";
import { getErrorMessage } from "@/lib/errors";
import { keepOpen } from "@/lib/fresh-start";
import { useAnnounce } from "@/lib/use-announce";

import { Sym, symbols } from "./sym";
import { fonts, usePageColors } from "./theme";
import { OFFLINE_SAVE_MESSAGE } from "./use-sheet-actions";

/** What was half written when a chat was left, until the app closes. */
const drafts = new Map<string, string>();

/** Where you write back (a comment, a reply): it grows with the words, and a round send button. */
export function MessageBox({
  label,
  sendLabel,
  maxLength,
  leading,
  draftKey,
  onSend,
}: {
  /** What goes in it, also its placeholder, e.g. "Add a comment". */
  label: string;
  sendLabel: string;
  maxLength: number;
  /** A button before the words, 44 round, e.g. to send a photo. */
  leading?: ReactNode;
  /** Keeps what isn't sent yet for when you come back, under this name (whose, and where). */
  draftKey?: string;
  onSend: (text: string) => Promise<void>;
}): JSX.Element {
  const c = usePageColors();
  const isOffline = useIsOffline();
  const [text, setText] = useState(() =>
    draftKey === undefined ? "" : (drafts.get(draftKey) ?? "")
  );
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAnnounce(error);
  // Nor does a new day throw away half a reply (lib/fresh-start.ts).
  const isWriting = text !== "";
  useEffect(() => (isWriting ? keepOpen() : undefined), [isWriting]);
  const canSend = text.trim() !== "" && !isSending;

  function write(next: string) {
    setText(next);
    if (draftKey === undefined) return;
    if (next === "") drafts.delete(draftKey);
    else drafts.set(draftKey, next);
  }

  async function send() {
    if (!canSend) return;
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsSending(true);
    try {
      await onSend(text);
      // Unless the next one is being written already.
      setText((now) => (now === text ? "" : now));
      if (draftKey !== undefined && drafts.get(draftKey) === text) drafts.delete(draftKey);
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't send it. Try again."));
    } finally {
      setIsSending(false);
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 8,
          borderRadius: 27,
          borderWidth: 1,
          borderColor: c.hairline,
          backgroundColor: c.field,
          paddingLeft: leading === undefined ? 16 : 4,
          paddingRight: 4,
          paddingVertical: 4,
        }}
      >
        {leading}
        <TextInput
          accessibilityLabel={label}
          value={text}
          onChangeText={write}
          placeholder={label}
          placeholderTextColor={c.placeholder}
          selectionColor={c.text}
          cursorColor={c.text}
          multiline
          maxLength={maxLength}
          style={{
            flex: 1,
            minHeight: 44,
            maxHeight: 140,
            paddingVertical: 12,
            fontFamily: fonts.medium,
            fontSize: 15,
            color: c.fieldText,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sendLabel}
          accessibilityState={{ disabled: !canSend, busy: isSending }}
          disabled={!canSend}
          onPress={() => void send()}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 999,
            backgroundColor: c.text,
            alignItems: "center",
            justifyContent: "center",
            opacity: !canSend ? 0.35 : pressed ? 0.7 : 1,
          })}
        >
          {isSending ? (
            <ActivityIndicator color={c.page} />
          ) : (
            <Sym symbol={symbols.send} size={18} color={c.page} weight="bold" />
          )}
        </Pressable>
      </View>
      {error !== null ? (
        <Text
          accessibilityRole="alert"
          style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.danger }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
