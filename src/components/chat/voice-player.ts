import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { useSyncExternalStore } from "react";

/**
 * The one voice note playing: starting another stops it, as on any phone. Kept outside React so it
 * goes on while you scroll past it; the chat stops it when you leave.
 */
type Playing = {
  /** The message it belongs to. */
  id: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  /** How far in, and how long it is once known, in seconds. */
  at: number;
  seconds: number;
  rate: number;
};

const RATES = [1, 1.5, 2];
const NOTHING: Playing = {
  id: null,
  isPlaying: false,
  isLoading: false,
  at: 0,
  seconds: 0,
  rate: 1,
};

let playing = NOTHING;
let player: AudioPlayer | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<Playing>): void {
  playing = { ...playing, ...next };
  for (const listener of listeners) listener();
}

function start(id: string, uri: string, from: number): void {
  player?.remove();
  const mine = createAudioPlayer({ uri }, { updateInterval: 100 });
  player = mine;
  set({ id, isPlaying: true, isLoading: true, at: from, seconds: 0 });
  let isMoved = from === 0;
  mine.addListener("playbackStatusUpdate", (status) => {
    if (player !== mine) return;
    if (!isMoved && status.isLoaded) {
      isMoved = true;
      void mine.seekTo(from).catch(() => undefined);
    }
    if (status.didJustFinish || status.error !== null) {
      stopVoice();
      return;
    }
    set({
      isPlaying: status.playing || (playing.isPlaying && !status.isLoaded),
      isLoading: !status.isLoaded,
      at: isMoved ? status.currentTime : from,
      seconds: status.duration,
    });
  });
  // It plays with the phone on silent: you asked for it. Not over a call or a recording.
  void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
    .catch(() => undefined)
    .then(() => {
      if (player !== mine) return;
      mine.setPlaybackRate(playing.rate);
      mine.play();
    });
}

/** Plays it, or stops where it is. */
export function toggleVoice(id: string, uri: string): void {
  if (playing.id !== id || player === null) start(id, uri, 0);
  else if (playing.isPlaying) {
    player.pause();
    set({ isPlaying: false });
  } else {
    player.play();
    set({ isPlaying: true });
  }
}

/** Goes to a place in it, playing from there. */
export function seekVoice(id: string, uri: string, seconds: number): void {
  if (playing.id !== id || player === null) start(id, uri, seconds);
  else {
    set({ at: seconds });
    void player.seekTo(seconds).catch(() => undefined);
  }
}

/** Faster, then back to normal: 1, 1.5 and 2 times. */
export function nextRate(): void {
  const rate = RATES[(RATES.indexOf(playing.rate) + 1) % RATES.length];
  player?.setPlaybackRate(rate);
  set({ rate });
}

export function stopVoice(): void {
  player?.remove();
  player = null;
  set({ ...NOTHING, rate: playing.rate });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** This message's voice note, or null while it isn't the one playing. */
export function useVoice(id: string): Playing | null {
  return useSyncExternalStore(subscribe, () => (playing.id === id ? playing : null));
}
