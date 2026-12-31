import { Stack, type ErrorBoundaryProps } from "expo-router";
import { useThemeColor } from "heroui-native";
import { useEffect, type JSX } from "react";

import { AccountLeaving } from "@/components/account-leaving";
import { AccountUnavailable } from "@/components/account-unavailable";
import { ChatProvider } from "@/components/chat/chat-provider";
import { ErrorScreen } from "@/components/error-screen";
import { LoadingScreen } from "@/components/loading-screen";
import { OwnPictureProvider, PicturesProvider } from "@/components/people/pictures";
import { FinishProfile } from "@/components/settings/finish-profile";
import { TeamClosed } from "@/components/teams/team-closed";
import { TeamSetup } from "@/components/teams/team-setup";
import { rememberAccount } from "@/lib/accounts";
import { useCurrentUser } from "@/lib/use-current-user";
import { PushRegistration } from "@/lib/push";

/**
 * The tabs always sit under every pushed page and modal, even when the app opens straight onto
 * one (a link or a tapped push), so back and "done" always have somewhere to go.
 */
export const unstable_settings = { anchor: "(tabs)" };

/** A screen that throws shows this instead of a blank page: Try again, or back to the Board. */
export function ErrorBoundary(props: ErrorBoundaryProps): JSX.Element {
  return <ErrorScreen {...props} />;
}

/**
 * Signed-in area: the tabs, plus feature/task pages pushed over them and create/edit forms
 * shown as modals. Renders only once the user's profile is loaded and active.
 */
export default function AppLayout(): JSX.Element {
  const user = useCurrentUser();
  const background = useThemeColor("background");

  // Pages that draw their own header (back button, then the title) on the theme's page colour.
  const ownHeader = { headerShown: false, contentStyle: { backgroundColor: background } };
  // Form modals: native iOS sheets (swipe down to close); they draw their own ✕ and title too.
  // With unsaved changes, both the swipe and the ✕ ask first (useUnsavedGuard).
  // Pushed pages keep the native push and swipe back (from anywhere on the screen on iOS 26).
  const form = { presentation: "modal" as const, ...ownHeader };

  // This phone's list of accounts, for switching between them.
  useEffect(() => {
    if (user?.isActive === true) rememberAccount(user);
  }, [user]);

  if (user === undefined) return <LoadingScreen />;
  if (user !== null && user.deletesAt !== null)
    return <AccountLeaving deletesAt={user.deletesAt} />;
  if (user === null || !user.isActive) return <AccountUnavailable user={user} />;

  // Their team can't be used just now: it's paused, closing, or not set up yet. The server refuses
  // everything but their own account (convex/lib/auth.ts), so nothing else is shown.
  const { team } = user;
  const isHead = team !== null && team.headId === user._id;
  if (team !== null && team.status !== "active" && !(isHead && team.status === "setup")) {
    return <TeamClosed team={team} isHead={isHead} />;
  }
  if (team !== null && isHead && (team.status === "setup" || team.setupStep !== null)) {
    return (
      <OwnPictureProvider user={user}>
        <TeamSetup team={team} />
      </OwnPictureProvider>
    );
  }

  // Just joined: one more page before the app itself (and before it asks about notifications).
  if (user.needsProfile) {
    return (
      <PicturesProvider>
        <FinishProfile />
      </PicturesProvider>
    );
  }

  const pages = (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      {/* Every page and form draws its own bar and title (ui/page.tsx). */}
      <Stack.Screen name="board/[view]" options={{ title: "Board", ...ownHeader }} />
      <Stack.Screen
        name="features/[featureId]/index"
        options={{ title: "Feature", ...ownHeader }}
      />
      <Stack.Screen
        name="features/[featureId]/people/[userId]"
        options={{ title: "Person", ...ownHeader }}
      />
      <Stack.Screen name="tasks/[taskId]/index" options={{ title: "Task", ...ownHeader }} />
      <Stack.Screen name="settings/index" options={{ title: "Settings", ...ownHeader }} />
      <Stack.Screen name="settings/account" options={{ title: "Account", ...ownHeader }} />
      <Stack.Screen
        name="settings/confirm-email"
        options={{ title: "Confirm your email", ...ownHeader }}
      />
      <Stack.Screen name="settings/people/index" options={{ title: "People", ...ownHeader }} />
      <Stack.Screen name="settings/people/[userId]" options={{ title: "Person", ...ownHeader }} />
      <Stack.Screen name="settings/team" options={{ title: "My team", ...ownHeader }} />
      <Stack.Screen name="settings/teams/[teamId]" options={{ title: "Team", ...ownHeader }} />
      <Stack.Screen
        name="settings/teams/people/[userId]"
        options={{ title: "Person", ...ownHeader }}
      />
      <Stack.Screen name="settings/teams/new" options={{ title: "New team", ...form }} />
      <Stack.Screen name="settings/team-rules" options={{ title: "Team rules", ...ownHeader }} />
      <Stack.Screen
        name="settings/notifications"
        options={{ title: "Notifications", ...ownHeader }}
      />
      <Stack.Screen
        name="settings/privacy"
        options={{ title: "Privacy and security", ...ownHeader }}
      />
      <Stack.Screen name="settings/data" options={{ title: "Data and storage", ...ownHeader }} />
      <Stack.Screen name="settings/help" options={{ title: "Help", ...ownHeader }} />
      <Stack.Screen name="settings/versions" options={{ title: "App versions", ...ownHeader }} />
      <Stack.Screen name="settings/about" options={{ title: "About Cadence", ...ownHeader }} />
      <Stack.Screen name="feedback/[feedbackId]" options={{ title: "Feedback", ...ownHeader }} />
      <Stack.Screen name="feedback/index" options={{ title: "Feedback", ...ownHeader }} />
      <Stack.Screen name="activity" options={{ title: "Activity", ...ownHeader }} />
      <Stack.Screen name="logs/[userId]" options={{ title: "Logs", ...ownHeader }} />
      {/* Swiping a message to the right answers it, so only the edge swipes back. */}
      <Stack.Screen
        name="chats/[chatId]/index"
        options={{ title: "Chat", fullScreenGestureEnabled: false, ...ownHeader }}
      />
      <Stack.Screen
        name="chats/[chatId]/thread/[messageId]"
        options={{ title: "Thread", fullScreenGestureEnabled: false, ...ownHeader }}
      />
      <Stack.Screen name="chats/[chatId]/info" options={{ title: "Chat details", ...ownHeader }} />
      <Stack.Screen name="chats/new" options={{ title: "New group", ...form }} />
      <Stack.Screen name="talks/[talkId]" options={{ title: "Talk", ...ownHeader }} />
      <Stack.Screen name="talks/new" options={{ title: "New talk", ...form }} />
      <Stack.Screen name="features/new" options={{ title: "New feature", ...form }} />
      <Stack.Screen name="features/[featureId]/edit" options={{ title: "Edit feature", ...form }} />
      <Stack.Screen name="tasks/new" options={{ title: "New task", ...form }} />
      <Stack.Screen name="tasks/[taskId]/edit" options={{ title: "Edit task", ...form }} />
      <Stack.Screen name="logs/write" options={{ title: "Today's log", ...form }} />
    </Stack>
  );
  // On no team, so there are no pictures of others, and nothing to push about.
  if (user.isSuperAdmin) return <OwnPictureProvider user={user}>{pages}</OwnPictureProvider>;
  return (
    <PicturesProvider>
      {/* The team's chats, connected while the app is on the screen. */}
      <ChatProvider>{pages}</ChatProvider>
      {/* The phone registers for pushes and opens what a tapped one is about. */}
      <PushRegistration />
    </PicturesProvider>
  );
}
