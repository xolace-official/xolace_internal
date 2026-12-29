import { useRouter } from "expo-router";
import type { JSX } from "react";
import { Text, useWindowDimensions, View } from "react-native";

import { MAX_BOARD_WIDTH, REFERENCE_WIDTH } from "@/components/board/board-theme";

import { Page, PAGE_GUTTER, type PageProps } from "./page";
import { PillButton } from "./pill-button";
import { DetailSkeleton, ListSkeleton } from "./skeleton";
import { fonts, usePageColors } from "./theme";

/**
 * Sizes for the detail pages: `s` scales points drawn for a 402-wide screen (capped at 520 wide),
 * `content` is the column's width inside the side gutters.
 */
export function usePageSize(): { s: number; content: number } {
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, MAX_BOARD_WIDTH);
  return { s: width / REFERENCE_WIDTH, content: width - PAGE_GUTTER * 2 };
}

/** Back to wherever the page was opened from, or to the Board after a deep link. */
export function useGoBack(): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace("/"));
}

/** A page opened from another one: a back button, then the page's frame (`Page`). */
export function DetailPage(props: Omit<PageProps, "leading" | "isForm">): JSX.Element {
  const goBack = useGoBack();
  return <Page {...props} leading={{ kind: "back", onPress: goBack }} />;
}

/** What a page shows until it's loaded: the shape of a list, or of a page about one thing. */
export function PageLoading({ shape = "list" }: { shape?: "list" | "detail" }): JSX.Element {
  return shape === "detail" ? <DetailSkeleton /> : <ListSkeleton />;
}

/** For a link that points at nothing (a wrong or deleted id): what happened, and a way on. */
export function PageNotFound({
  title = "Nothing here",
  message,
}: {
  title?: string;
  message: string;
}): JSX.Element {
  const c = usePageColors();
  const router = useRouter();
  return (
    <View style={{ gap: 24 }}>
      <View style={{ gap: 8 }}>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: fonts.extraBold, fontSize: 30, letterSpacing: -0.9, color: c.text }}
        >
          {title}
        </Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: c.muted }}>
          {message}
        </Text>
      </View>
      <PillButton label="Go to the Board" onPress={() => router.replace("/")} />
    </View>
  );
}
