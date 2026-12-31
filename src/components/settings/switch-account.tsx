import { useState, type JSX } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { Avatar } from "@/components/people/avatar";
import { PicturesOf } from "@/components/people/pictures";
import { SelectList } from "@/components/ui/select-list";
import { Sheet, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { fonts, usePageColors } from "@/components/ui/theme";
import { button } from "@/constants/theme";
import { tick } from "@/lib/haptics";
import { useOtherAccounts, type SavedAccount } from "@/lib/accounts";

import { useSwitchAccount } from "./use-switch-account";

/** Its team, or Cadence itself for whoever runs it. */
const placeOf = (account: SavedAccount): string => account.team ?? "Cadence";

/** One line that turns back on itself, an arrow at each end, as on Airbnb's "Switch to hosting". */
function SwitchIcon({ size, color }: { size: number; color: string }): JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5.8 14.3V6.2a3.1 3.1 0 0 1 6.2 0v11.6a3.1 3.1 0 0 0 6.2 0V9.9M2.4 10.9l3.4 3.4 3.4-3.4M14.8 13.3l3.4-3.4 3.4 3.4"
        stroke={color}
        strokeWidth={2.1}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Airbnb's "Switch to hosting": a dark pill that floats over the bottom of Profile (and of Teams).
 * Only there while another account is signed in on this phone. With one it says where it goes; with
 * several it asks which.
 */
export function SwitchAccount({
  isOverTabs = false,
}: {
  /** The tab bar below already leaves room for the phone's own bar. */
  isOverTabs?: boolean;
}): JSX.Element | null {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const others = useOtherAccounts();
  const { switchTo, isSwitching, error } = useSwitchAccount();
  const [isChoosing, setIsChoosing] = useState(false);
  const [only] = others;
  if (only === undefined) return null;
  const label = others.length > 1 ? "Switch account" : `Switch to ${placeOf(only)}`;

  return (
    <View
      style={{
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 20,
        paddingBottom: 16 + (isOverTabs ? 0 : insets.bottom),
        pointerEvents: "box-none",
      }}
    >
      {error !== null ? (
        <Text
          accessibilityRole="alert"
          style={{
            overflow: "hidden",
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: 8,
            backgroundColor: c.panel,
            fontFamily: fonts.medium,
            fontSize: 14,
            color: c.danger,
          }}
        >
          {error}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={others.length > 1 ? undefined : `Signed in as ${only.name}`}
        accessibilityState={{ busy: isSwitching }}
        disabled={isSwitching}
        onPress={() => {
          tick();
          if (others.length > 1) setIsChoosing(true);
          else void switchTo(only);
        }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          height: button.large,
          maxWidth: "100%",
          paddingHorizontal: 24,
          borderRadius: 999,
          backgroundColor: c.text,
          boxShadow: "0 6px 20px rgba(0,0,0,0.22)",
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {isSwitching ? (
          <ActivityIndicator color={c.page} />
        ) : (
          <SwitchIcon size={22} color={c.page} />
        )}
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          style={{ flexShrink: 1, fontFamily: fonts.semibold, fontSize: 16, color: c.page }}
        >
          {label}
        </Text>
      </Pressable>
      {isChoosing ? (
        <ChooseAccount
          accounts={others}
          onClose={(chosen) => {
            setIsChoosing(false);
            if (chosen !== null) void switchTo(chosen);
          }}
        />
      ) : null}
    </View>
  );
}

/** The accounts to choose from; choosing closes the card, and then it switches. */
function Choices({
  accounts,
  chosen,
  onChoose,
}: {
  accounts: SavedAccount[];
  chosen: SavedAccount | null;
  onChoose: (account: SavedAccount) => void;
}): JSX.Element {
  const { close } = useSheet();
  return (
    <SelectList
      label="Account"
      options={accounts.map((account) => ({
        value: account.slot,
        label: placeOf(account),
        description: `${account.name}, ${account.email}`,
        leading: <Avatar size={40} name={account.name} />,
      }))}
      selected={chosen === null ? [] : [chosen.slot]}
      onPick={(slot) => {
        const account = accounts.find((one) => one.slot === slot);
        if (account === undefined) return;
        onChoose(account);
        close();
      }}
    />
  );
}

function ChooseAccount({
  accounts,
  onClose,
}: {
  accounts: SavedAccount[];
  onClose: (chosen: SavedAccount | null) => void;
}): JSX.Element {
  const insets = useSafeAreaInsets();
  const [chosen, setChosen] = useState<SavedAccount | null>(null);
  return (
    <Sheet onClose={() => onClose(chosen)}>
      <SheetHeader title="Switch account" note="You stay signed in to this one." />
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 12 }}>
        <PicturesOf people={accounts}>
          <Choices accounts={accounts} chosen={chosen} onChoose={setChosen} />
        </PicturesOf>
      </View>
    </Sheet>
  );
}
