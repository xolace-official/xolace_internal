import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { stopVoice } from "./voice-player";

/** Speech needs one channel and a quarter of the size of music. */
const OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 48_000,
  isMeteringEnabled: true,
};
/** The bars drawn for a voice note, however long it is. */
const BARS = 36;
const LOOK_MS = 100;
export const LONGEST_SECONDS = 5 * 60;
/** Quieter than this is drawn as silence (decibels, 0 is the loudest). */
const QUIET = -50;

export type Recorded = { uri: string; type: string; seconds: number; bars: readonly number[] };

function toBars(levels: readonly number[]): number[] {
  if (levels.length === 0) return Array.from({ length: BARS }, () => 0);
  return Array.from({ length: BARS }, (_, i) => {
    const from = Math.floor((i * levels.length) / BARS);
    const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / BARS));
    // Two decimals: it goes with the message.
    return Math.round(Math.max(...levels.slice(from, to)) * 100) / 100;
  });
}

/**
 * Records a voice note. `start` says whether it began: not when the phone was asking for the
 * microphone (the finger is gone by then) or won't give it. `finish` answers with the note, or null
 * when it's too short to be one. Nothing recorded is kept unless it's finished.
 */
export function useRecorder({ onRefused }: { onRefused: (why: string) => void }) {
  const recorder = useAudioRecorder(OPTIONS);
  const [isOn, setIsOn] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const levels = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  /** Goes up with each start and end, so a start that's still getting ready can be called off. */
  const run = useRef(0);
  const isGoing = useRef(false);

  const quieten = async (): Promise<void> => {
    clearInterval(timer.current);
    setIsOn(false);
    setSeconds(0);
    setLevel(0);
    if (!isGoing.current) return;
    isGoing.current = false;
    await recorder.stop().catch(() => undefined);
    // Left on, everything else on an iPhone plays through the earpiece.
    await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
  };

  const start = async (): Promise<boolean> => {
    const mine = ++run.current;
    const isMine = () => run.current === mine;
    const { granted, canAskAgain } = await getRecordingPermissionsAsync();
    if (!granted) {
      const now = canAskAgain ? await requestRecordingPermissionsAsync() : { granted: false };
      onRefused(
        now.granted
          ? "Now hold the microphone to record."
          : "Cadence can't use the microphone. You can allow it in your phone's settings."
      );
      return false;
    }
    if (!isMine()) return false;
    stopVoice();
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
    } catch {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      if (isMine()) onRefused("Couldn't start recording. Try again.");
      return false;
    }
    if (!isMine()) {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      return false;
    }
    levels.current = [];
    recorder.record({ forDuration: LONGEST_SECONDS });
    isGoing.current = true;
    setIsOn(true);
    timer.current = setInterval(() => {
      const { metering = QUIET, durationMillis } = recorder.getStatus();
      const loud = Math.min(1, Math.max(0, (metering - QUIET) / -QUIET));
      levels.current.push(loud);
      setLevel(loud);
      // It stops itself at the longest; the time shown stays there until it's sent or thrown away.
      setSeconds((before) => Math.max(before, durationMillis / 1000));
    }, LOOK_MS);
    return true;
  };

  const finish = async (): Promise<Recorded | null> => {
    run.current += 1;
    if (!isGoing.current) return null;
    const lasted = Math.max(seconds, recorder.getStatus().durationMillis / 1000);
    const bars = toBars(levels.current);
    await quieten();
    const { uri } = recorder;
    if (uri === null || lasted < 0.8) return null;
    return { uri, type: "audio/mp4", seconds: Math.round(lasted * 10) / 10, bars };
  };

  const cancel = async (): Promise<void> => {
    run.current += 1;
    await quieten();
  };

  // Leaving the chat or the app throws it away: nothing records unseen.
  const stop = useRef(cancel);
  useEffect(() => {
    stop.current = cancel;
  });
  useEffect(() => {
    const state = AppState.addEventListener("change", (now) => {
      if (now === "background") void stop.current();
    });
    return () => {
      state.remove();
      run.current += 1;
      clearInterval(timer.current);
      if (isGoing.current)
        void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      isGoing.current = false;
    };
  }, []);

  return { isOn, seconds, level, start, finish, cancel };
}
