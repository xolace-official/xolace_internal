import { Tabs } from "expo-router/js-tabs";
import type { JSX } from "react";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { NewDot, useUnseen } from "@/components/ui/bell-button";
import { useToCheck } from "@/components/task/use-to-check";
import { TeamsHome } from "@/components/teams/teams-home";
import { Sym, symbols, type SymbolSpec } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { layout } from "@/constants/theme";
import { tick } from "@/lib/haptics";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

/** A tab's icon: an outline, filled in while its tab is open, as on the phone's own tab bars. */
function tabIcon(symbol: SymbolSpec, symbolOn: SymbolSpec) {
  return function TabIcon({ focused }: { focused: boolean }): JSX.Element {
    const c = usePageColors();
    return (
      <Sym
        symbol={focused ? symbolOn : symbol}
        size={layout.tabIconSize}
        color={focused ? c.primaryText : c.muted}
      />
    );
  };
}

const ICONS = {
  board: tabIcon(symbols.tabBoard, symbols.tabBoardOn),
  tasks: tabIcon(symbols.tabTasks, symbols.tabTasksOn),
  talks: tabIcon(symbols.tabTalks, symbols.tabTalksOn),
  logs: tabIcon(symbols.tabLogs, symbols.tabLogsOn),
  profile: tabIcon(symbols.tabProfile, symbols.tabProfileOn),
};

const PersonIcon = ICONS.profile;
const ListIcon = ICONS.tasks;

/** Tasks' icon, with a red dot while something waits for your answer (its To check part). */
function TasksIcon({ focused }: { focused: boolean }): JSX.Element {
  const toCheck = useToCheck(useNow())?.length ?? 0;
  return (
    <View>
      <ListIcon focused={focused} />
      {toCheck > 0 ? <NewDot style={{ top: -2, right: -4 }} /> : null}
    </View>
  );
}

/** Profile's icon, with a red dot while its bell has something new. */
function ProfileIcon({ focused }: { focused: boolean }): JSX.Element {
  const unseen = useUnseen();
  return (
    <View>
      <PersonIcon focused={focused} />
      {unseen > 0 ? <NewDot style={{ top: -2, right: -4 }} /> : null}
    </View>
  );
}

/**
 * The first page: the tabs, or, for whoever runs Cadence, the teams (they're on none, so there's no
 * Board for them). The parent (app) layout has already loaded the signed-in user.
 */
export default function TabsLayout(): JSX.Element {
  return useSignedInUser().isSuperAdmin ? <TeamsHome /> : <TeamTabs />;
}

/** The tab bar. */
function TeamTabs(): JSX.Element {
  const unseen = useUnseen();
  const toCheck = useToCheck(useNow())?.length ?? 0;
  const reduceMotion = useReducedMotion();
  const c = usePageColors();

  return (
    <Tabs
      screenListeners={{ tabPress: tick }}
      screenOptions={{
        // Switching tabs: the new one slides in a little and fades up (none with Reduce Motion).
        animation: reduceMotion ? "none" : "shift",
        headerShown: false,
        tabBarActiveTintColor: c.primaryText,
        tabBarInactiveTintColor: c.muted,
        // The bar is the page's colour (black or off-white) on every tab, with a hairline above.
        tabBarStyle: { backgroundColor: c.page, borderTopColor: c.hairline },
        sceneStyle: { backgroundColor: c.page },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Board",
          tabBarIcon: ICONS.board,
        }}
      />
      <Tabs.Screen
        name="my-tasks"
        options={{
          title: "Tasks",
          tabBarIcon: TasksIcon,
          tabBarAccessibilityLabel: toCheck > 0 ? `Tasks, ${toCheck} to check` : "Tasks",
        }}
      />
      <Tabs.Screen
        name="talks"
        options={{
          title: "Talks",
          tabBarIcon: ICONS.talks,
        }}
      />
      <Tabs.Screen
        name="logs"
        options={{
          title: "Logs",
          tabBarIcon: ICONS.logs,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ProfileIcon,
          tabBarAccessibilityLabel: unseen > 0 ? "Profile, new activity" : "Profile",
        }}
      />
    </Tabs>
  );
}
