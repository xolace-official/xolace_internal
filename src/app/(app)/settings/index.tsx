import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { Avatar } from "@/components/people/avatar";
import { LogOutRow } from "@/components/settings/log-out-row";
import { SettingRow } from "@/components/settings/setting-row";
import { THEME_LABELS, ThemeSheet } from "@/components/settings/theme-sheet";
import { DetailPage } from "@/components/ui/detail-page";
import { ListRow } from "@/components/ui/list-row";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useThemeChoice } from "@/lib/theme-preference";
import { useSignedInUser } from "@/lib/use-current-user";

/** Settings, by topic, like WhatsApp's: you at the top, then a row for each. */
export default function SettingsScreen(): JSX.Element {
  const user = useSignedInUser();
  const router = useRouter();
  const c = usePageColors();
  const theme = useThemeChoice();
  // Whoever runs Cadence is on no team: nothing to be told about, and no Profile tab to log out from.
  const hasTeam = !user.isSuperAdmin;
  const [isPickingTheme, setIsPickingTheme] = useState(false);
  return (
    <DetailPage canRefresh={false} title="Settings">
      <View>
        <ListRow
          leading={<Avatar size={60} name={user.name} />}
          leadingWidth={60}
          accessibilityLabel={`${user.name}, ${user.title}`}
          accessibilityHint="Your account"
          isFirst
          minHeight={84}
          onPress={() => router.push("/settings/account")}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              numberOfLines={1}
              style={{ fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: c.text }}
            >
              {user.name}
            </Text>
            {user.title !== "" ? (
              <Text
                numberOfLines={1}
                style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}
              >
                {user.title}
              </Text>
            ) : null}
          </View>
          <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />
        </ListRow>
        {hasTeam ? (
          <SettingRow
            isFirst
            symbol={symbols.bell}
            title="Notifications"
            detail="Tasks, talks, reminders"
            onPress={() => router.push("/settings/notifications")}
          />
        ) : null}
        <SettingRow
          isFirst={!hasTeam}
          symbol={symbols.moon}
          title="Theme"
          detail={THEME_LABELS[theme]}
          onPress={() => setIsPickingTheme(true)}
        />
        <SettingRow
          symbol={symbols.password}
          title="Privacy and security"
          detail="Password, who sees what"
          onPress={() => router.push("/settings/privacy")}
        />
        {hasTeam ? (
          <SettingRow
            symbol={symbols.data}
            title="Data and storage"
            detail="Get a copy of your data"
            onPress={() => router.push("/settings/data")}
          />
        ) : null}
        {hasTeam ? (
          <SettingRow
            symbol={symbols.help}
            title="Help"
            detail="How it works, send feedback"
            onPress={() => router.push("/settings/help")}
          />
        ) : null}
        {hasTeam ? null : (
          <SettingRow
            symbol={symbols.copyOut}
            title="App versions"
            detail="What went out, and who must update"
            onPress={() => router.push("/settings/versions")}
          />
        )}
        <SettingRow
          symbol={symbols.info}
          title="About Cadence"
          detail={`Version ${Constants.expoConfig?.version ?? "1.0"}`}
          onPress={() => router.push("/settings/about")}
        />
      </View>
      {hasTeam ? null : (
        <View
          style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: c.hairline, paddingTop: 12 }}
        >
          <LogOutRow />
        </View>
      )}
      {isPickingTheme ? <ThemeSheet onClose={() => setIsPickingTheme(false)} /> : null}
    </DetailPage>
  );
}
