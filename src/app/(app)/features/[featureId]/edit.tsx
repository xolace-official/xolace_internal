import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { JSX } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { toDateOnly } from "@convex/lib/dates";

import { Screen } from "@/components/screen";
import { OnlyIf } from "@/components/planning/only-if";
import { useToast } from "@/components/ui/toast";
import { FeatureForm } from "@/components/planning/feature-form";
import { NotFound } from "@/components/planning/not-found";
import { FormSkeleton } from "@/components/ui/skeleton";

export default function EditFeatureScreen(): JSX.Element {
  const { featureId } = useLocalSearchParams<{ featureId: Id<"features"> }>();
  const data = useQuery(api.features.get, { featureId });
  const updateFeature = useMutation(api.features.update);
  const router = useRouter();
  const toast = useToast();

  if (data === undefined) {
    return (
      <Screen isForm title="Edit feature">
        <FormSkeleton />
      </Screen>
    );
  }
  if (data === null) return <NotFound what="feature" />;
  const { feature } = data;

  return (
    <OnlyIf area="work" level="edit">
      <FeatureForm
        title="Edit feature"
        initial={{
          title: feature.title,
          description: feature.description,
          expectedResult: feature.expectedResult,
          sourceNote: feature.sourceNote,
          deadline: toDateOnly(feature.deadline),
        }}
        submitLabel="Save changes"
        onSubmit={async (values) => {
          await updateFeature({ featureId, ...values });
          toast("Feature saved");
          // Opened straight from a link or a web refresh, there may be nothing to go back to.
          if (router.canGoBack()) router.back();
          else router.replace({ pathname: "/features/[featureId]", params: { featureId } });
        }}
      />
    </OnlyIf>
  );
}
