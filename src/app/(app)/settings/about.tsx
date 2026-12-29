import Constants from "expo-constants";
import type { JSX } from "react";
import { Platform, View } from "react-native";

import { SettingNote } from "@/components/settings/setting-row";
import { DetailPage } from "@/components/ui/detail-page";
import { Fact } from "@/components/ui/section";

/** Settings → About Cadence: which version this is, and what it's for. */
export default function AboutScreen(): JSX.Element {
  const phone = Platform.OS === "ios" ? "iPhone" : "Android";
  return (
    <DetailPage canRefresh={false} title="About Cadence">
      <View style={{ gap: 26 }}>
        <SettingNote>
          Cadence keeps the team&apos;s promises in one place: one owner and one deadline for each
          task, a short log each day, and nothing called done until someone has checked it.
        </SettingNote>
        <View>
          <Fact isFirst label="Version" value={Constants.expoConfig?.version ?? "?"} />
          <Fact label="Made for" value={phone} />
          <Fact label="Letters" value="Montserrat, SIL Open Font License" />
        </View>
      </View>
    </DetailPage>
  );
}
