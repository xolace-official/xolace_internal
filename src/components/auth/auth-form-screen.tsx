import { useRouter } from "expo-router";
import type { JSX, ReactNode } from "react";
import { View } from "react-native";

import { FormError } from "@/components/planning/form-error";
import { Page, type PageProps } from "@/components/ui/page";
import { LinkButton, PillButton } from "@/components/ui/pill-button";

/**
 * Every signed-out form: the same page as everywhere else, with a back button, one thing to do at
 * the bottom (above the keyboard) and the other way in under it.
 */
export function AuthFormScreen({
  title,
  subtitle,
  step,
  error,
  button,
  isBusy = false,
  onSubmit,
  link,
  children,
}: {
  title: string;
  subtitle?: string;
  /** The first step of several (a team's head joining). */
  step?: PageProps["step"];
  /** Why the last try didn't work, above the button. */
  error: string | null;
  button: string;
  isBusy?: boolean;
  onSubmit: () => void;
  link?: { label: string; onPress: () => void };
  children: ReactNode;
}): JSX.Element {
  const router = useRouter();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/welcome"));
  return (
    <Page
      isForm
      title={title}
      subtitle={subtitle}
      step={step}
      leading={{ kind: "back", onPress: goBack }}
      footer={
        <View style={{ gap: 6 }}>
          {error !== null ? (
            <View style={{ paddingBottom: 6 }}>
              <FormError message={error} />
            </View>
          ) : null}
          <PillButton label={button} isLoading={isBusy} onPress={onSubmit} />
          {link !== undefined ? <LinkButton label={link.label} onPress={link.onPress} /> : null}
        </View>
      }
    >
      <View style={{ gap: 26, paddingTop: 8 }}>{children}</View>
    </Page>
  );
}
