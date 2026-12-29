import type { JSX, ReactNode } from "react";

import { Screen } from "@/components/screen";
import { PageNotFound } from "@/components/ui/detail-page";
import { useSignedInUser } from "@/lib/use-current-user";

/**
 * Hides admin screens from members who reach them by link. Cosmetic only: the server
 * rejects every admin action from members anyway.
 */
export function AdminOnly({ children }: { children: ReactNode }): JSX.Element {
  const user = useSignedInUser();
  if (user.role === "admin") return <>{children}</>;
  return (
    <Screen isForm>
      <PageNotFound title="Only for admins" message="Ask an admin if this needs doing." />
    </Screen>
  );
}
