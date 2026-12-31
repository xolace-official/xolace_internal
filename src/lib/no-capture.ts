import { useFocusEffect } from "expo-router";
import * as ScreenCapture from "expo-screen-capture";
import { useCallback } from "react";

/** Two pages side by side, one sliding over the other, still count as one stretch. */
const LINGER_MS = 600;
const RETRY_MS = 1000;

let holders = 0;
let isOn = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Brings the phone in line with whether a page that can't be captured is on the screen. */
async function settle(): Promise<void> {
  const wanted = holders > 0;
  if (wanted === isOn) return;
  isOn = wanted;
  try {
    if (wanted) {
      await ScreenCapture.preventScreenCaptureAsync();
      // iPhone's app switcher; on Android it's part of the first.
      if (process.env.EXPO_OS === "ios") await ScreenCapture.enableAppSwitcherProtectionAsync(1);
    } else {
      await ScreenCapture.allowScreenCaptureAsync();
      if (process.env.EXPO_OS === "ios") await ScreenCapture.disableAppSwitcherProtectionAsync();
    }
  } catch {
    // Turning it on matters more than anything here: keep at it while the page is open.
    isOn = !wanted;
    if (process.env.EXPO_OS !== "web") plan(RETRY_MS);
  }
}

function plan(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void settle(), ms);
}

function hold(): () => void {
  holders += 1;
  clearTimeout(timer);
  void settle();
  return () => {
    holders -= 1;
    // The page is still sliding away: it stays off until that's done.
    if (holders === 0) plan(LINGER_MS);
  };
}

/**
 * While this page is on the screen, the phone refuses screenshots and screen recordings of the app
 * (Android) or makes them blank (iPhone), and hides it in the app switcher. For what a team writes
 * to each other: a photo of the screen with another phone is the one thing nothing can stop.
 */
export function useNoCapture(): void {
  useFocusEffect(useCallback(() => hold(), []));
}
