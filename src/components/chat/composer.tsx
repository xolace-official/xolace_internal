import { useEffect, useRef, useState, type ComponentRef, type JSX } from "react";
import { Pressable, Text, TextInput, View, type GestureResponderEvent } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { CHAT_LIMITS } from "@convex/lib/constants";

import { Sym, symbols } from "@/components/ui/sym";
import { fonts, useChatColors, usePageColors } from "@/components/ui/theme";
import { keepOpen } from "@/lib/fresh-start";
import { tick } from "@/lib/haptics";
import { useAnnounce } from "@/lib/use-announce";

import { length } from "./clock";
import { useRecorder, type Recorded } from "./use-recorder";

/** What was half written in each chat, until the app closes. */
const drafts = new Map<string, string>();

/** Let go sooner than this and it was a tap: it goes on recording without the finger. */
const TAP_MS = 300;
/** Slid this far to the left, the voice note is thrown away. */
const CANCEL_AT = 90;

/** The message being answered or changed, over the box. */
export type Aside = { kind: "reply" | "edit"; id: string; title: string; words: string };

/**
 * Where you write, as in WhatsApp: + for a photo, a file, a task or a poll, the words, the camera,
 * and one button that is the microphone until there's something to send. Hold it to record and let
 * go to send, sliding left to throw it away; or tap it, and send when you're done.
 */
export function Composer({
  draftKey,
  aside,
  editing,
  label,
  onTyping,
  onSend,
  onVoice,
  onAdd,
  onCamera,
  onDropAside,
  onRefused,
}: {
  /** Keeps what isn't sent yet for when you come back, under this name (whose, and where). */
  draftKey: string;
  aside: Aside | null;
  /** The words of the message being changed; null while writing a new one. */
  editing: string | null;
  label: string;
  /** False once there's nothing in it. */
  onTyping: (isTyping: boolean) => void;
  onSend: (text: string) => void;
  onVoice: (note: Recorded) => void;
  onAdd: () => void;
  onCamera: () => void;
  onDropAside: () => void;
  /** Says why it can't record. */
  onRefused: (why: string) => void;
}): JSX.Element {
  const c = usePageColors();
  const chat = useChatColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [draft, setDraft] = useState(() => drafts.get(draftKey) ?? "");
  // Changing a message has words of its own; the draft waits behind it.
  const [change, setChange] = useState<{ id: string; text: string } | null>(null);
  const isEditing = editing !== null && aside !== null;
  const text = isEditing ? (change?.id === aside.id ? change.text : editing) : draft;
  const canSend = text.trim() !== "" && !(isEditing && text.trim() === editing.trim());
  const isWriting = text !== "";
  // A new day never throws away half a message (lib/fresh-start.ts).
  useEffect(() => (isWriting ? keepOpen() : undefined), [isWriting]);
  // Answering or changing one: ready to type.
  const asideId = aside === null ? null : `${aside.kind}/${aside.id}`;
  useEffect(() => {
    if (asideId === null) return;
    const timer = setTimeout(() => input.current?.focus(), 120);
    return () => clearTimeout(timer);
  }, [asideId]);

  function write(next: string) {
    if (isEditing) {
      setChange({ id: aside.id, text: next });
      return;
    }
    setDraft(next);
    if (next === "") drafts.delete(draftKey);
    else drafts.set(draftKey, next);
    onTyping(next.trim() !== "");
  }
  function send() {
    if (!canSend) return;
    onSend(text.trim());
    if (isEditing) setChange(null);
    else {
      setDraft("");
      drafts.delete(draftKey);
    }
  }

  const recorder = useRecorder({ onRefused });
  // "held": as long as the finger is down. "free": until it's sent or thrown away.
  const [hold, setHold] = useState<"held" | "free" | null>(null);
  const [slid, setSlid] = useState(0);
  const press = useRef({ at: 0, x: 0, isDown: false, handled: false });
  const isRecording = hold !== null && recorder.isOn;
  useAnnounce(isRecording ? "Recording" : null);
  useEffect(() => (isRecording ? keepOpen() : undefined), [isRecording]);

  async function begin(how: "held" | "free") {
    setHold(how);
    setSlid(0);
    const did = await recorder.start();
    if (did) tick();
    else setHold(null);
  }
  async function done() {
    setHold(null);
    setSlid(0);
    const note = await recorder.finish();
    if (note !== null) onVoice(note);
    else onRefused("Too short. Hold to record, let go to send.");
  }
  async function drop() {
    tick();
    setHold(null);
    setSlid(0);
    await recorder.cancel();
  }

  const showsMic = !canSend && !isEditing && !isWriting;

  return (
    <View style={{ gap: 6 }}>
      {aside === null ? null : (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderRadius: 14,
            backgroundColor: chat.theirs.fill,
            paddingLeft: 16,
          }}
        >
          <View style={{ flex: 1, paddingVertical: 8 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 13.5, color: c.primaryText }}>
              {aside.title}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.medium, fontSize: 14, color: chat.theirs.muted }}
            >
              {aside.words}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={aside.kind === "edit" ? "Don't change it" : "Don't reply to it"}
            onPress={() => {
              setChange(null);
              onDropAside();
            }}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Sym symbol={symbols.close} size={15} color={chat.theirs.muted} />
          </Pressable>
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        {isRecording ? (
          <Recording
            seconds={recorder.seconds}
            level={recorder.level}
            isFree={hold === "free"}
            slid={slid}
            onDrop={() => void drop()}
          />
        ) : (
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "flex-end",
              borderRadius: 24,
              backgroundColor: chat.theirs.fill,
              paddingHorizontal: 2,
              paddingVertical: 2,
            }}
          >
            {isEditing ? (
              <View style={{ width: 12 }} />
            ) : (
              <IconButton
                symbol={symbols.add}
                label="Add a photo, a file, a task or a poll"
                color={chat.theirs.ink}
                onPress={onAdd}
              />
            )}
            <TextInput
              ref={input}
              accessibilityLabel={label}
              value={text}
              onChangeText={write}
              placeholder={label}
              placeholderTextColor={chat.theirs.muted}
              selectionColor={chat.send}
              cursorColor={chat.send}
              multiline
              maxLength={CHAT_LIMITS.text}
              style={{
                flex: 1,
                minHeight: 44,
                maxHeight: 140,
                paddingTop: 11,
                paddingBottom: 11,
                fontFamily: fonts.medium,
                fontSize: 16,
                color: chat.theirs.ink,
              }}
            />
            {showsMic ? (
              <IconButton
                symbol={symbols.camera}
                label="Take a photo"
                color={chat.theirs.ink}
                onPress={onCamera}
              />
            ) : (
              <View style={{ width: 12 }} />
            )}
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            hold !== null
              ? "Send the voice note"
              : showsMic
                ? "Record a voice note"
                : isEditing
                  ? "Save the change"
                  : "Send"
          }
          accessibilityState={{ disabled: !showsMic && !canSend }}
          disabled={!showsMic && !canSend && hold === null}
          // The finger may slide well away from it while it records.
          pressRetentionOffset={{ top: 600, left: 600, right: 600, bottom: 600 }}
          onPressIn={({ nativeEvent }) => {
            press.current.handled = false;
            if (!showsMic || hold !== null) return;
            press.current = {
              at: nativeEvent.timestamp,
              x: acrossOf(nativeEvent),
              isDown: true,
              handled: true,
            };
            void begin("held");
          }}
          onTouchMove={({ nativeEvent }) => {
            if (!press.current.isDown) return;
            const far = Math.max(0, press.current.x - acrossOf(nativeEvent));
            setSlid(Math.min(far, CANCEL_AT));
            if (far >= CANCEL_AT) {
              press.current.isDown = false;
              void drop();
            }
          }}
          onPressOut={({ nativeEvent }) => {
            if (!press.current.isDown) return;
            press.current.isDown = false;
            if (nativeEvent.timestamp - press.current.at < TAP_MS) setHold((now) => now && "free");
            else void done();
          }}
          onPress={() => {
            // The end of the touch that started it.
            if (press.current.handled) {
              press.current.handled = false;
              return;
            }
            if (hold !== null) void done();
            // A screen reader presses without a finger down.
            else if (showsMic) void begin("free");
            else send();
          }}
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: chat.send,
            opacity: !showsMic && !canSend && hold === null ? 0.4 : 1,
            transform: [{ scale: hold === "held" ? 1.25 : 1 }],
          }}
        >
          <Sym
            symbol={
              hold === "free" || (hold === null && !showsMic)
                ? isEditing
                  ? symbols.check
                  : symbols.send
                : symbols.micOn
            }
            size={22}
            weight="semibold"
            color={chat.onSend}
          />
        </Pressable>
      </View>
    </View>
  );
}

/** How far across the screen the finger is. */
const acrossOf = ({ touches, pageX }: GestureResponderEvent["nativeEvent"]): number =>
  touches?.[0]?.pageX ?? pageX;

function IconButton({
  symbol,
  label,
  color,
  onPress,
}: {
  symbol: (typeof symbols)[keyof typeof symbols];
  label: string;
  color: string;
  onPress: () => void;
}): JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.5 : 1,
      })}
    >
      <Sym symbol={symbol} size={22} color={color} />
    </Pressable>
  );
}

/** In place of the words while recording: how long so far, how loud, and how to throw it away. */
function Recording({
  seconds,
  level,
  isFree,
  slid,
  onDrop,
}: {
  seconds: number;
  level: number;
  isFree: boolean;
  slid: number;
  onDrop: () => void;
}): JSX.Element {
  const c = usePageColors();
  const { theirs } = useChatColors();
  const isStill = useReducedMotion();
  const blink = useSharedValue(1);
  useEffect(() => {
    if (!isStill) {
      blink.set(withRepeat(withTiming(0.25, { duration: 700, easing: Easing.linear }), -1, true));
    }
  }, [blink, isStill]);
  const dot = useAnimatedStyle(() => ({ opacity: blink.get() }));
  return (
    <View
      style={{
        flex: 1,
        height: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        borderRadius: 24,
        paddingLeft: isFree ? 4 : 16,
        paddingRight: 16,
        backgroundColor: theirs.fill,
      }}
    >
      {isFree ? (
        <IconButton
          symbol={symbols.trash}
          label="Throw it away"
          color={c.danger}
          onPress={onDrop}
        />
      ) : null}
      <Animated.View
        style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger }, dot]}
      />
      <Text
        style={{
          minWidth: 40,
          fontFamily: fonts.semibold,
          fontSize: 16,
          fontVariant: ["tabular-nums"],
          color: theirs.ink,
        }}
      >
        {length(seconds)}
      </Text>
      {isFree ? (
        <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.hairline }}>
          <View
            style={{
              width: `${Math.round(level * 100)}%`,
              height: 6,
              borderRadius: 3,
              backgroundColor: theirs.ink,
            }}
          />
        </View>
      ) : (
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            textAlign: "center",
            fontFamily: fonts.medium,
            fontSize: 14,
            color: theirs.muted,
            opacity: 1 - slid / (CANCEL_AT * 1.2),
            transform: [{ translateX: -slid / 2 }],
          }}
        >
          ‹ Slide to cancel
        </Text>
      )}
    </View>
  );
}
