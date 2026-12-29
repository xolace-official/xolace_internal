import type { JSX } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";

import { useRefresh } from "@/lib/use-refresh";

import { usePageColors } from "./theme";

/**
 * A page's `refreshControl`: the phone's own spinner when it's pulled down. `color`: the spinner on
 * iOS, where it sits on the page itself. A ScrollView hands it the rest of its props.
 */
export function PullToRefresh({
  color,
  ...props
}: { color?: string } & Partial<RefreshControlProps>): JSX.Element {
  const c = usePageColors();
  const { isRefreshing, refresh } = useRefresh();
  return (
    <RefreshControl
      {...props}
      refreshing={isRefreshing}
      onRefresh={refresh}
      tintColor={color ?? c.muted}
      colors={[c.text]}
      progressBackgroundColor={c.panelHigh}
    />
  );
}
