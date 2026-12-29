import { useQuery } from "convex/react";
import { useLocalSearchParams } from "expo-router";
import type { JSX } from "react";

import { api } from "@convex/_generated/api";

import { PersonPage } from "@/components/people/person-page";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { useSignedInUser } from "@/lib/use-current-user";

/** Someone on your team. */
export default function PersonScreen(): JSX.Element {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const me = useSignedInUser();
  const users = useQuery(api.users.list);
  const settings = useQuery(api.settings.list);

  if (users === undefined || settings === undefined) {
    return (
      <DetailPage>
        <PageLoading shape="detail" />
      </DetailPage>
    );
  }
  const person = users.find((u) => u._id === userId);
  if (person === undefined) {
    return (
      <DetailPage title="Person">
        <PageNotFound message="Nobody on the team matches this link." />
      </DetailPage>
    );
  }

  const reviewer = settings.find((x) => x.key === "adminTaskReviewer")?.value;
  return (
    <PersonPage
      person={person}
      headId={me.team?.headId ?? null}
      activeAdmins={users.filter((u) => u.isActive && u.role === "admin").length}
      isReviewer={
        typeof reviewer === "object" && reviewer !== null && reviewer.userId === person._id
      }
    />
  );
}
