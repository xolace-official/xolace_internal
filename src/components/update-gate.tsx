import { useConvex } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { useEffect, useRef, useState, type JSX } from "react";
import { AppState, Linking, Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";

import { useIsOffline } from "@/components/offline-banner";
import { FormError } from "@/components/planning/form-error";
import { PillButton } from "@/components/ui/pill-button";
import { Sheet, SheetScrollView, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { fonts, usePageColors } from "@/components/ui/theme";
import { OFFLINE_SAVE_MESSAGE } from "@/components/ui/use-sheet-actions";
import { hasUnsaved } from "@/lib/fresh-start";
import { useAnnounce } from "@/lib/use-announce";

type Release = NonNullable<FunctionReturnType<typeof api.releases.newerThan>>;
/**
 * How this phone gets it: over the air, or from a page (TestFlight, or the file). `preview`: a
 * development copy (Expo Go), which can show the card but can't be updated.
 */
type Way = { by: "air" } | { by: "page"; url: string } | { by: "preview" };
type Offer = { release: Release; way: Way };

/** The version said "not now" to: it isn't offered again until the app is next opened. */
let later: string | null = null;

const VERSION = Constants.expoConfig?.version ?? "?";

/**
 * Offers a newer version when Cadence opens or comes back. It can be left for later, unless it's one
 * everyone must have (convex/releases.ts): then the card stays until it's installed. Only ever shown
 * when this phone can really get it, so nobody is shut out by a version that hasn't reached them.
 */
export function UpdateGate(): JSX.Element | null {
  const client = useConvex();
  const [offer, setOffer] = useState<Offer | null>(null);
  const isLooking = useRef(false);

  useEffect(() => {
    let isGone = false;
    async function look() {
      // Updating builds the app again, which would throw away what is being typed.
      if (isLooking.current || hasUnsaved()) return;
      isLooking.current = true;
      try {
        const release = await client.query(api.releases.newerThan, { version: VERSION });
        const way = release === null ? null : await wayTo(release);
        if (isGone) return;
        const isWanted =
          release !== null && way !== null && (release.isRequired || later !== release.version);
        setOffer(isWanted ? { release, way } : null);
      } catch {
        // No connection, or Expo didn't answer: it looks again next time.
      } finally {
        isLooking.current = false;
      }
    }
    void look();
    const state = AppState.addEventListener("change", (next) => {
      if (next === "active") void look();
    });
    return () => {
      isGone = true;
      state.remove();
    };
  }, [client]);

  if (offer === null) return null;
  return (
    <Sheet
      // Another kind of card (it became one everyone must have) starts again.
      key={`${offer.release.version} ${offer.release.isRequired}`}
      grabberColor={offer.release.isRequired ? "transparent" : undefined}
      onClose={() => {
        later = offer.release.version;
        setOffer(null);
      }}
    >
      <UpdateCard {...offer} />
    </Sheet>
  );
}

async function wayTo(release: Release): Promise<Way | null> {
  if (__DEV__) return { by: "preview" };
  if (!Updates.isEnabled) return null;
  // Another build's updates never fit this one: it needs the new build itself.
  if (Updates.runtimeVersion !== release.runtimeVersion) {
    const url = Platform.OS === "ios" ? release.iosUrl : release.androidUrl;
    return url === null ? null : { by: "page", url };
  }
  // One already downloaded (the phone does that by itself as it opens) counts too.
  const { isAvailable } = await Updates.checkForUpdateAsync();
  return isAvailable ? { by: "air" } : null;
}

function UpdateCard({ release, way }: Offer): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const isOffline = useIsOffline();
  const { close, setLocked } = useSheet();
  const { isDownloading, downloadProgress } = Updates.useUpdates();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useAnnounce(error);
  const isStuck = release.isRequired || isBusy;
  useEffect(() => setLocked(isStuck), [isStuck, setLocked]);

  async function update() {
    if (way.by === "preview") {
      close();
      return;
    }
    if (isOffline) {
      setError(OFFLINE_SAVE_MESSAGE);
      return;
    }
    setError(null);
    setIsBusy(true);
    try {
      if (way.by === "page") {
        await Linking.openURL(way.url);
        setIsBusy(false);
        return;
      }
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync(); // starts Cadence again, on the new version
    } catch {
      setError("The update didn't come through. Check your connection and try again.");
      setIsBusy(false);
    }
  }

  const percent =
    isDownloading && downloadProgress !== undefined ? Math.round(downloadProgress * 100) : null;
  return (
    <View style={{ flexShrink: 1, paddingBottom: insets.bottom + 12 }}>
      <SheetHeader
        title={release.isRequired ? "Update Cadence to carry on" : "There's a new Cadence"}
        note={`Version ${release.version}. You have ${VERSION}.`}
        canClose={!release.isRequired}
        isBusy={isBusy}
      />
      <SheetScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8, gap: 4 }}
      >
        <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.muted }}>
          What&apos;s new
        </Text>
        <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 23, color: c.text }}>
          {release.notes}
        </Text>
      </SheetScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 12 }}>
        {way.by === "preview" ? (
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted }}>
            This is a development copy, so the button only closes this card.
          </Text>
        ) : null}
        <FormError message={error} />
        <PillButton
          label={percent === null ? "Update now" : `Downloading, ${percent}%`}
          isLoading={isBusy && percent === null}
          isDisabled={isBusy}
          onPress={() => void update()}
        />
        {release.isRequired ? null : (
          <PillButton label="Later" variant="secondary" isDisabled={isBusy} onPress={close} />
        )}
      </View>
    </View>
  );
}
