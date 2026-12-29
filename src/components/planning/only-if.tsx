import type { JSX, ReactNode } from "react";

import type { Access, AccessArea } from "@convex/lib/access";

import { Screen } from "@/components/screen";
import { PageNotFound } from "@/components/ui/detail-page";
import { useCan } from "@/lib/use-can";

/**
 * Hides a form from people who can't use it and reach it by link. Cosmetic only: the server
 * refuses them anyway.
 */
export function OnlyIf<A extends AccessArea>({
  area,
  level,
  children,
}: {
  area: A;
  level: Access[A];
  children: ReactNode;
}): JSX.Element {
  if (useCan(area, level)) return <>{children}</>;
  return (
    <Screen isForm>
      <PageNotFound title="You can't do this" message="Ask the head of your team if you need to." />
    </Screen>
  );
}
