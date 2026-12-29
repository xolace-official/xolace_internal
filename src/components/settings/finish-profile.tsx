import { useMutation } from "convex/react";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import { PROFILE_LIMITS } from "@convex/lib/constants";

import { useIsOffline } from "@/components/offline-banner";
import { Field } from "@/components/planning/field";
import { FormError } from "@/components/planning/form-error";
import { Page } from "@/components/ui/page";
import { LinkButton, PillButton } from "@/components/ui/pill-button";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser } from "@/lib/use-current-user";

import { DETAILS } from "./account-sheets";
import { YourPicture } from "./your-picture";

/**
 * The last step of joining, shown once instead of the app: a picture, what you do and a line about
 * you, all optional. Done or Skip, the server remembers, and the Board takes its place.
 */
export function FinishProfile(): JSX.Element {
  const user = useSignedInUser();
  const finish = useMutation(api.account.finishProfile);
  const isOffline = useIsOffline();
  const [title, setTitle] = useState(user.title);
  const [about, setAbout] = useState(user.about);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function leave(details: { title?: string; about?: string }) {
    if (isBusy) return;
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      // The page goes away by itself once the server has it.
      await finish(details);
    } catch (e) {
      setError(getErrorMessage(e));
      setIsBusy(false);
    }
  }

  return (
    <Page
      isForm
      title="Finish your profile"
      subtitle="So your team knows who you are. You can change it later in Account."
      footer={
        <View style={{ gap: 6 }}>
          {error !== null ? (
            <View style={{ paddingBottom: 6 }}>
              <FormError message={error} />
            </View>
          ) : null}
          <PillButton
            label="Done"
            isLoading={isBusy}
            onPress={() => void leave({ title, about })}
          />
          <LinkButton label="Skip for now" onPress={() => void leave({})} />
        </View>
      }
    >
      <View style={{ gap: 26, paddingTop: 12 }}>
        <YourPicture />
        <Field
          label={DETAILS.title.label}
          value={title}
          onChangeText={setTitle}
          placeholder={DETAILS.title.hint}
          maxLength={PROFILE_LIMITS.title}
        />
        <Field
          label={DETAILS.about.label}
          value={about}
          onChangeText={setAbout}
          placeholder={DETAILS.about.hint}
          maxLength={PROFILE_LIMITS.about}
        />
      </View>
    </Page>
  );
}
