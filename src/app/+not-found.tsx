import type { JSX } from "react";

import { Screen } from "@/components/screen";
import { PageNotFound } from "@/components/ui/detail-page";

/** Any address that doesn't exist (a stale link into the app). */
export default function NotFoundScreen(): JSX.Element {
  return (
    <Screen>
      <PageNotFound message="This page doesn't exist. The link may be old." />
    </Screen>
  );
}
