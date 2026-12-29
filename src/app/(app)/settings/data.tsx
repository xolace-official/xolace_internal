import { useConvex } from "convex/react";
import { useState, type JSX } from "react";
import { Share, View } from "react-native";

import { api } from "@convex/_generated/api";

import { useIsOffline } from "@/components/offline-banner";
import { FormError } from "@/components/planning/form-error";
import { dataAsText } from "@/components/settings/data-text";
import { SettingNote } from "@/components/settings/setting-row";
import { DetailPage } from "@/components/ui/detail-page";
import { PillButton } from "@/components/ui/pill-button";
import { Section } from "@/components/ui/section";
import { getErrorMessage } from "@/lib/errors";

/** Settings → Data and storage: take a copy of your data, and what is kept where. */
export default function DataScreen(): JSX.Element {
  const convex = useConvex();
  const isOffline = useIsOffline();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function share() {
    if (isOffline) {
      setError("You're offline. Try again once you're back online.");
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      const data = await convex.query(api.account.myData, {});
      await Share.share({ title: "My Cadence data", message: dataAsText(data) });
    } catch (e) {
      setError(getErrorMessage(e, "Your data couldn't be shared. Try again."));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <DetailPage canRefresh={false} title="Data and storage">
      <View style={{ gap: 26 }}>
        <Section title="Your data">
          <View style={{ gap: 16 }}>
            <SettingNote>
              A copy of your details, your tasks, your daily logs and what talks gave you, as plain
              text. Save it to your notes or files, or send it to yourself.
            </SettingNote>
            <FormError message={error} />
            <PillButton label="Get a copy" isLoading={isBusy} onPress={() => void share()} />
          </View>
        </Section>
        <Section title="What is kept">
          <View style={{ gap: 12 }}>
            <SettingNote>
              On this phone: only that you&apos;re signed in, and the theme you chose.
            </SettingNote>
            <SettingNote>
              Everything else is on Cadence&apos;s server. Deadlines, reviews, talks and daily logs
              are never deleted, so the team can always look back.
            </SettingNote>
          </View>
        </Section>
      </View>
    </DetailPage>
  );
}
