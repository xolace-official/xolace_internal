import { Stack } from "expo-router";
import { useThemeColor } from "heroui-native";
import type { JSX } from "react";

import { AuthDraftProvider } from "@/components/auth/auth-draft";
import { useSignInAgain } from "@/lib/accounts";

export const unstable_settings = { anchor: "welcome" };

/** Signed-out screens, one question at a time, in the theme's page colour. */
export default function AuthLayout(): JSX.Element {
  const background = useThemeColor("background");
  return (
    <AuthDraftProvider email={useSignInAgain() ?? ""}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: background } }}>
        <Stack.Screen name="welcome" options={{ title: "Welcome" }} />
        <Stack.Screen name="sign-in" options={{ title: "Sign in" }} />
        <Stack.Screen name="password" options={{ title: "Password" }} />
        <Stack.Screen name="sign-up" options={{ title: "Join your team" }} />
        <Stack.Screen name="about-you" options={{ title: "About you" }} />
        <Stack.Screen name="reset-password" options={{ title: "Forgot password?" }} />
      </Stack>
    </AuthDraftProvider>
  );
}
