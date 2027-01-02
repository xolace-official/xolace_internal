import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { useFonts } from "expo-font";
import { Stack, useNavigationContainerRef } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { HeroUINativeProvider, useThemeColor } from "heroui-native";
import { useEffect, useState, type JSX } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useScreenStatusBar } from "@/components/ui/status-bar";
import { FONT_FILES, usePageColors } from "@/components/ui/theme";
import { LoadingScreen } from "@/components/loading-screen";
import { Opening } from "@/components/opening";
import { OfflineBanner } from "@/components/offline-banner";
import { ToastProvider } from "@/components/ui/toast";
import { UpdateGate } from "@/components/update-gate";
import { forgetAccount, namespaceOf, useAccountSlot } from "@/lib/accounts";
import { authStorage } from "@/lib/auth-storage";
import { convex } from "@/lib/convex";
import { useFreshStartEachDay, useRun } from "@/lib/fresh-start";
import { goToStart } from "@/lib/go-to-start";
import { applySavedTheme } from "@/lib/theme-preference";

import "../global.css";

// Keep the native splash up until the opening (components/opening.tsx) can take over from it.
void SplashScreen.preventAutoHideAsync();

/** The last start whose opening has played, and for whom: a new day plays it again. */
let openedRun = -1;
/** What's on screen was built for this account and start; anything else begins at its first page. */
let shownFor: string | null = null;

export default function RootLayout(): JSX.Element {
  const slot = useAccountSlot();
  const run = useRun();
  useFreshStartEachDay();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* A "code" in a link is one of ours (an email's button), never a sign-in code. */}
      {/* Another account (lib/accounts.ts) has its own tokens; the key starts everything afresh, so
          nothing of the last one's is left on screen. So does a new day (lib/fresh-start.ts). */}
      <ConvexAuthProvider
        key={`${slot}/${run}`}
        client={convex}
        storage={authStorage}
        storageNamespace={namespaceOf(slot)}
        shouldHandleCode={false}
      >
        <HeroUINativeProvider>
          <ToastProvider>
            <OfflineBanner>
              <RootNavigator />
            </OfflineBanner>
          </ToastProvider>
          <StatusBar style="auto" />
        </HeroUINativeProvider>
      </ConvexAuthProvider>
    </GestureHandlerRootView>
  );
}

/** Signed-out users only reach (auth); signed-in users only reach (app). */
function RootNavigator(): JSX.Element {
  // From convex/react: waits until the server has accepted the auth token.
  const { isLoading, isAuthenticated } = useConvexAuth();
  const slot = useAccountSlot();
  const run = useRun();
  const navigation = useNavigationContainerRef();
  const [isOpening, setIsOpening] = useState(true);
  // Changing account shows the word without the show.
  const [isQuick] = useState(() => openedRun === run);
  const background = useThemeColor("background");
  const statusBar = useScreenStatusBar(usePageColors().statusBar);
  // Montserrat for the Board. If a font fails to load, carry on with the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  // The theme chosen on this device (Settings → Dark mode) applies before the first screen shows.
  const [themeReady, setThemeReady] = useState(false);
  useEffect(() => {
    void applySavedTheme().finally(() => setThemeReady(true));
  }, []);
  const shellReady = themeReady && (fontsLoaded || fontError !== null);
  const isReady = !isLoading && shellReady;

  // The opening covers the rest of the loading. (Offline it leaves by itself, so the banner and
  // "Waiting for a connection" show.)
  useEffect(() => {
    if (!shellReady) return;
    openedRun = run;
    void SplashScreen.hideAsync();
  }, [shellReady, run]);

  // The navigator keeps its pages when it's built again: another account, or a new day, begins at
  // the first page instead, not on the last one's.
  const now = `${slot}/${run}`;
  useEffect(() => {
    if (!isReady) return;
    if (shownFor !== null && shownFor !== now) {
      goToStart(navigation, isAuthenticated ? "(app)" : "(auth)");
    }
    shownFor = now;
  }, [isReady, isAuthenticated, now, navigation]);

  // Signed out (or its sign-in ended): no longer an account to switch to.
  useEffect(() => {
    if (!isLoading && !isAuthenticated) forgetAccount(slot);
  }, [isLoading, isAuthenticated, slot]);

  // Mount the navigator only once auth is known, so a link into the app opens its page
  // instead of bouncing through the sign-in screen.
  const pages = !isReady ? (
    <LoadingScreen />
  ) : (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: background },
        // Signing in or out swaps the whole app for the welcome screens: a cross-fade, not a push.
        animation: "fade",
        ...statusBar,
      }}
    >
      <Stack.Protected guard={isAuthenticated} redirectTo="/welcome">
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated} redirectTo="/">
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Screen name="+not-found" />
    </Stack>
  );
  return (
    <>
      {pages}
      {shellReady && isOpening ? (
        <Opening isReady={isReady} isQuick={isQuick} onDone={() => setIsOpening(false)} />
      ) : null}
      {/* Once the opening has left: a newer version to have, if there is one. */}
      {isReady && !isOpening ? <UpdateGate /> : null}
    </>
  );
}
