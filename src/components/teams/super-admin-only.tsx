import type { JSX, ReactNode } from "react";

import { DetailPage, PageNotFound } from "@/components/ui/detail-page";
import { useSignedInUser } from "@/lib/use-current-user";

/** For everyone but whoever runs Cadence, these pages don't exist. The server refuses them too. */
export function SuperAdminOnly({ children }: { children: ReactNode }): JSX.Element {
  if (useSignedInUser().isSuperAdmin) return <>{children}</>;
  return (
    <DetailPage>
      <PageNotFound message="There's no page at this link." />
    </DetailPage>
  );
}
