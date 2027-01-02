import { useRouter } from "expo-router";
import { useEffect, useRef, type JSX } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DotField } from "@/components/auth/dot-field";
import { FormError } from "@/components/planning/form-error";
import { useSwitchAccount } from "@/components/settings/use-switch-account";
import { PAGE_GUTTER } from "@/components/ui/page";
import { LinkButton, PillButton } from "@/components/ui/pill-button";
import { StatusBar } from "@/components/ui/status-bar";
import { fonts, usePageColors } from "@/components/ui/theme";
import { spacing } from "@/constants/theme";
import { useOtherAccounts, useSignInAgain } from "@/lib/accounts";

/** Largest the dot field gets, so it doesn't sprawl on a tablet. */
const MAX_FIELD_WIDTH = 420;

/** The first page: the dots that spell "cadence", what the app is for, and the two ways in. */
export default function WelcomeScreen(): JSX.Element {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = usePageColors();
  const { width: windowWidth } = useWindowDimensions();
  const [other] = useOtherAccounts();
  const { switchTo, error } = useSwitchAccount();
  // Switching to an account whose sign-in had ended: straight on to its password, once.
  const again = useSignInAgain();
  const isAsked = useRef(false);
  useEffect(() => {
    if (again === null || isAsked.current) return;
    isAsked.current = true;
    router.push("/password");
  }, [again, router]);
  const fieldWidth = Math.min(windowWidth - spacing.xl * 2, MAX_FIELD_WIDTH);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.page,
        paddingTop: insets.top,
        paddingBottom: insets.bottom + 12,
        paddingHorizontal: PAGE_GUTTER,
      }}
    >
      <StatusBar style={c.statusBar} />

      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <DotField width={fieldWidth} color={c.text} />
      </View>

      <View style={{ width: "100%", maxWidth: MAX_FIELD_WIDTH, alignSelf: "center", gap: 10 }}>
        <View style={{ gap: 8, paddingBottom: 18 }}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
            style={{
              fontFamily: fonts.extraBold,
              fontSize: 30,
              lineHeight: 36,
              letterSpacing: -0.9,
              color: c.text,
            }}
          >
            Nothing gets forgotten
          </Text>
          <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 23, color: c.muted }}>
            What your team said it would do, who has it, and whether it&apos;s done.
          </Text>
        </View>
        <PillButton label="Sign in" onPress={() => router.push("/sign-in")} />
        <PillButton
          label="I have an invite"
          variant="secondary"
          onPress={() => router.push("/sign-up")}
        />
        <FormError message={error} />
        {/* Another account is still signed in here: the way back to it. */}
        {other !== undefined ? (
          <LinkButton
            label={`Back to ${other.team ?? "running Cadence"}`}
            onPress={() => void switchTo(other)}
          />
        ) : null}
      </View>
    </View>
  );
}
