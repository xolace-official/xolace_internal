import { useQuery } from "convex/react";
import { useLocalSearchParams } from "expo-router";
import type { JSX } from "react";

import { api } from "@convex/_generated/api";

import { PersonPage } from "@/components/people/person-page";
import { PicturesOf } from "@/components/people/pictures";
import { SuperAdminOnly } from "@/components/teams/super-admin-only";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";

/** Someone on any team, for whoever runs Cadence. */
export default function TeamPersonScreen(): JSX.Element {
  return (
    <SuperAdminOnly>
      <TeamPerson />
    </SuperAdminOnly>
  );
}

function TeamPerson(): JSX.Element {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const found = useQuery(api.users.oneOfTeam, { userId });
  if (found === undefined) {
    return (
      <DetailPage>
        <PageLoading shape="detail" />
      </DetailPage>
    );
  }
  if (found === null) {
    return (
      <DetailPage title="Person">
        <PageNotFound message="Nobody matches this link." />
      </DetailPage>
    );
  }
  return (
    <PicturesOf people={[found.person]}>
      <PersonPage {...found} />
    </PicturesOf>
  );
}
