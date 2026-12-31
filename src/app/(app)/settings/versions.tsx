import { useMutation, useQuery } from "convex/react";
import { useState, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";
import { formatDeadline } from "@convex/lib/dates";

import { useIsOffline } from "@/components/offline-banner";
import { FormError } from "@/components/planning/form-error";
import { SettingNote, SwitchRow } from "@/components/settings/setting-row";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { Fact, Section } from "@/components/ui/section";
import { symbols } from "@/components/ui/sym";
import { useToast } from "@/components/ui/toast";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { getErrorMessage } from "@/lib/errors";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

/** Settings → App versions, for whoever runs Cadence: what went out, and whether everyone must have it. */
export default function VersionsScreen(): JSX.Element {
  return useSignedInUser().isSuperAdmin ? (
    <Versions />
  ) : (
    <DetailPage title="">
      <PageNotFound message="This page is for whoever runs Cadence." />
    </DetailPage>
  );
}

function Versions(): JSX.Element {
  const releases = useQuery(api.releases.list);
  const setRequired = useMutation(api.releases.setRequired);
  const isOffline = useIsOffline();
  const toast = useToast();
  const now = useNow();
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (releases === undefined) {
    return (
      <DetailPage title="App versions">
        <PageLoading />
      </DetailPage>
    );
  }
  if (releases.length === 0) {
    return (
      <DetailPage title="App versions">
        <SettingNote>
          No version has been sent out yet. Once one is, it shows here, and you can say whether
          everyone must have it.
        </SettingNote>
      </DetailPage>
    );
  }
  const [latest] = releases;
  const isRequired = releases.some((release) => release.isRequired);

  async function letGo() {
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    try {
      await setRequired({ isRequired: false });
      toast("People can update later");
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }

  return (
    <DetailPage title="App versions">
      <View style={{ gap: 26 }}>
        <View style={{ gap: 8 }}>
          <SwitchRow
            isFirst
            symbol={symbols.copyOut}
            title="Everyone must update"
            detail={isRequired ? "Cadence won't open without it" : "People can choose Later"}
            isOn={isRequired}
            onChange={(isOn) => (isOn ? setIsAsking(true) : void letGo())}
          />
          <FormError message={error} />
        </View>
        <Section title="Sent out">
          <View>
            {releases.map((release, i) => (
              <Fact
                key={release._id}
                isFirst={i === 0}
                label={`${release.version}, ${formatDeadline(release._creationTime, now)}`}
                value={release.notes}
              />
            ))}
          </View>
        </Section>
      </View>
      {isAsking ? (
        <ConfirmDialog
          action={{
            key: "must",
            label: "Everyone must update",
            confirm: {
              title: `Must everyone have ${latest.version}?`,
              message:
                "On every team, anyone on an older version has to update before they can use Cadence again.",
              label: "Yes, everyone",
            },
            run: async () => {
              await setRequired({ isRequired: true });
              toast("Everyone must update now");
            },
          }}
          onClose={() => setIsAsking(false)}
        />
      ) : null}
    </DetailPage>
  );
}
