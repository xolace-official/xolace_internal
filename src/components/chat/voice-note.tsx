import type { JSX, ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Sym, symbols } from "@/components/ui/sym";
import { fonts } from "@/components/ui/theme";

import { length } from "./clock";
import type { ChatMessage } from "./feed";
import { nextRate, seekVoice, toggleVoice, useVoice } from "./voice-player";

const WIDTH = 150;
const HEIGHT = 30;
/** For a note whose loudness didn't come with it. */
const FLAT = Array.from({ length: 36 }, () => 0.15);

/** A voice note: play, its loudness as bars (tap one to go there) and how fast; under them how long
 * it is, with when it was sent at the other end of the same line. */
export function VoiceNote({
  message,
  ink,
  muted,
  end,
  onHold,
}: {
  message: ChatMessage;
  ink: string;
  muted: string;
  /** The time, and its ticks. */
  end: ReactNode;
  onHold: () => void;
}): JSX.Element | null {
  const now = useVoice(message.id);
  const { voice } = message;
  if (voice === null) return null;
  const seconds = voice.seconds || now?.seconds || 0;
  const done = now === null || seconds === 0 ? 0 : Math.min(1, now.at / seconds);
  const bars = voice.bars.length === 0 ? FLAT : voice.bars;
  const isPlaying = now?.isPlaying === true;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingRight: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${isPlaying ? "Pause" : "Play"} the voice note, ${length(seconds)}`}
          onPress={() => toggleVoice(message.id, voice.uri)}
          onLongPress={onHold}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.5 : 1,
          })}
        >
          {now?.isLoading === true && isPlaying ? (
            <ActivityIndicator color={ink} />
          ) : (
            <Sym symbol={isPlaying ? symbols.pause : symbols.play} size={24} color={ink} />
          )}
        </Pressable>
        <Pressable
          accessible={false}
          hitSlop={{ top: 8, bottom: 4 }}
          onPress={({ nativeEvent }) =>
            seekVoice(
              message.id,
              voice.uri,
              Math.min(1, Math.max(0, nativeEvent.locationX / WIDTH)) * seconds
            )
          }
          onLongPress={onHold}
          style={{
            width: WIDTH,
            height: HEIGHT,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {bars.map((loud, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{
                width: 2.5,
                height: Math.max(3, loud * HEIGHT),
                borderRadius: 2,
                backgroundColor: ink,
                opacity: (i + 0.5) / bars.length <= done ? 1 : 0.35,
              }}
            />
          ))}
        </Pressable>
        {now === null ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Playing at ${now.rate} times. Change the speed`}
            hitSlop={10}
            onPress={nextRate}
            style={{
              minWidth: 38,
              height: 24,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: muted,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text
              allowFontScaling={false}
              style={{ fontFamily: fonts.bold, fontSize: 12, color: ink }}
            >
              {`${now.rate}×`}
            </Text>
          </Pressable>
        )}
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          paddingLeft: 50,
        }}
      >
        <Text
          maxFontSizeMultiplier={1.2}
          style={{ fontFamily: fonts.medium, fontSize: 12, color: muted }}
        >
          {length(now === null || now.at === 0 ? seconds : now.at)}
        </Text>
        {end}
      </View>
    </View>
  );
}
