import type { JSX } from "react";

import { Screen } from "@/components/screen";
import { PageNotFound } from "@/components/ui/detail-page";

/** For a feature/task link that points at nothing (e.g. a wrong id). */
export function NotFound({ what }: { what: "feature" | "task" }): JSX.Element {
  return (
    <Screen isForm>
      <PageNotFound message={`This ${what} doesn't exist.`} />
    </Screen>
  );
}
