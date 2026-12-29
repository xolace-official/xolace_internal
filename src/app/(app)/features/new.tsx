import { useMutation } from "convex/react";
import { useRouter } from "expo-router";
import type { JSX } from "react";

import { api } from "@convex/_generated/api";

import { OnlyIf } from "@/components/planning/only-if";
import { useToast } from "@/components/ui/toast";
import { EMPTY_FEATURE, FeatureForm } from "@/components/planning/feature-form";

export default function NewFeatureScreen(): JSX.Element {
  const createFeature = useMutation(api.features.create);
  const router = useRouter();
  const toast = useToast();

  return (
    <OnlyIf area="work" level="do">
      <FeatureForm
        initial={EMPTY_FEATURE}
        title="New feature"
        submitLabel="Create feature"
        onSubmit={async (values) => {
          const featureId = await createFeature(values);
          toast("Feature created");
          router.replace({ pathname: "/features/[featureId]", params: { featureId } });
        }}
      />
    </OnlyIf>
  );
}
