import { useRouter } from "expo-router";
import type { JSX, ReactNode } from "react";
import { View } from "react-native";

import { Page, type PageProps } from "@/components/ui/page";

/**
 * A tab, or a form in a modal (`isForm`: an ✕ at the top left, its button pinned above the
 * keyboard). Closing a form goes through its unsaved-changes guard (useUnsavedGuard), so edits
 * are never lost without asking.
 */
export function Screen({
  isForm = false,
  canClose = true,
  children,
  ...page
}: Pick<PageProps, "title" | "subtitle" | "menu" | "action" | "footer" | "isEmpty"> & {
  isForm?: boolean;
  /** false: a form with nothing left to cancel. */
  canClose?: boolean;
  children: ReactNode;
}): JSX.Element {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  return (
    <Page
      {...page}
      isForm={isForm}
      leading={isForm && canClose ? { kind: "close", onPress: close } : undefined}
    >
      <View style={{ gap: 24 }}>{children}</View>
    </Page>
  );
}
