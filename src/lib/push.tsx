import { useMutation } from "convex/react";
import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { useRouter, type Href } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

import { api } from "@convex/_generated/api";

import { goingSomewhere } from "@/lib/fresh-start";

/**
 * Pushes on the phone (Phase 7; the server sends them: convex/push.ts). Signed in and active,
 * the app asks once for permission, registers this phone's Expo push token, and opens what a push
 * is about when it's tapped (its `url`: a task, a talk, My Tasks for the digest, today's log for the
 * reminder), even from a cold start. iPhone and Android; Android shows them through one
 * notification channel, which has to exist before it asks for permission.
 * Expo Go can't register for pushes (on Android the library throws), so there nothing registers
 * and nobody is asked; everything waiting still shows in the app. An installed build also needs
 * the EAS project id (app.json → extra.eas.projectId) and, on Android, a Firebase (FCM) key.
 */

/** The page on the screen, when a push about it would only say what's there already (a chat). */
let onScreen: string | null = null;

/** Call it as a chat comes to the screen, and what it answers with once it's left. */
export function lookingAt(url: string): () => void {
  onScreen = url;
  return () => {
    if (onScreen === url) onScreen = null;
  };
}

// A push that arrives while the app is open still shows its banner, unless you're looking at it.
Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    const isNews = onScreen === null || request.content.data?.url !== onScreen;
    return {
      shouldShowBanner: isNews,
      shouldShowList: isNews,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
  },
});

function easProjectId(): string | undefined {
  const fromConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined)
    ?.eas?.projectId;
  const id = typeof fromConfig === "string" ? fromConfig : Constants.easConfig?.projectId;
  return typeof id === "string" && id !== "" ? id : undefined;
}

/** This phone's own token, once it has one. */
let thisPhone: string | undefined;

// Pushes already opened, so the cold-start one isn't opened again on the next mount.
const opened = new Set<string>();

/** The pages a push may open: a task, a talk, a piece of feedback, a chat, My Tasks (the digest), today's log (the
 * reminder), Feedback, or Activity (a problem, until 31 Dec 2026). */
function opensInApp(url: string): boolean {
  return (
    /^\/(tasks|talks|feedback|chats)\/[A-Za-z0-9]+$/.test(url) ||
    ["/my-tasks", "/logs/write", "/feedback", "/activity"].includes(url)
  );
}

/** Registers the phone and handles taps. Render once, inside the signed-in area. */
export function PushRegistration(): null {
  const savePushToken = useMutation(api.push.savePushToken);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const projectId = easProjectId();
      if (isRunningInExpoGo() || !Device.isDevice || projectId === undefined) return;
      try {
        if (Platform.OS === "android") {
          // Pushes without a channel of their own arrive on "default" (Expo's push service).
          await Notifications.setNotificationChannelAsync("default", {
            name: "Tasks and reminders",
            importance: AndroidImportance.HIGH,
          });
        }
        let { status } = await Notifications.getPermissionsAsync();
        if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
        if (status !== "granted" || cancelled) return;
        const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
        thisPhone = data;
        if (!cancelled) await savePushToken({ token: data });
      } catch {
        // No network, or a build that can't get a token (Expo Go): try again next launch.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [savePushToken]);

  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      if (response === null) return;
      const id = response.notification.request.identifier;
      const url = response.notification.request.content.data?.url;
      if (opened.has(id) || typeof url !== "string" || !opensInApp(url)) return;
      opened.add(id);
      goingSomewhere();
      router.push(url as Href);
    };
    Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch(() => undefined);
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router]);

  return null;
}

/** Before signing out: stop this phone getting the person's pushes. Never blocks signing out. */
export async function forgetThisPhone(
  clear: (phone: { token?: string }) => Promise<unknown>
): Promise<void> {
  // Expo Go never had any, so there's nothing of this phone's to forget.
  if (isRunningInExpoGo()) return;
  try {
    await clear({ token: thisPhone });
  } catch {
    // Offline: the server forgets it when someone else signs in on this phone, or on deactivation.
  }
}
