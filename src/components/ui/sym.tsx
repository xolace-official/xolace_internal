import { MaterialCommunityIcons } from "@expo/vector-icons";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ComponentProps, JSX } from "react";
import { Platform, View } from "react-native";

type SFSymbolName = Extract<SymbolViewProps["name"], string>;
type MaterialName = ComponentProps<typeof MaterialCommunityIcons>["name"];

/** An SF Symbol on iOS and the matching Material icon elsewhere; `fit` evens out their sizes. */
export type SymbolSpec = { ios: SFSymbolName; fallback: MaterialName; fit: number };

export const symbols = {
  dueSoon: { ios: "calendar.badge.clock", fallback: "calendar-clock", fit: 1.1 },
  overdue: { ios: "exclamationmark.triangle.fill", fallback: "alert", fit: 1 },
  waiting: { ios: "tray.full.fill", fallback: "inbox-full", fit: 1.05 },
  nextUp: { ios: "flag.checkered", fallback: "flag-checkered", fit: 1 },
  arrowUpRight: { ios: "arrow.up.right", fallback: "arrow-top-right", fit: 1 },
  progress: { ios: "chart.bar.doc.horizontal.fill", fallback: "chart-box", fit: 1.17 },
  myTasks: { ios: "checklist", fallback: "format-list-checks", fit: 1.15 },
  newFeature: { ios: "plus.rectangle.on.rectangle", fallback: "card-plus-outline", fit: 1.2 },
  propose: { ios: "lightbulb.fill", fallback: "lightbulb-on", fit: 1.1 },
  calendar: { ios: "calendar", fallback: "calendar-month", fit: 1.1 },
  close: { ios: "xmark", fallback: "close", fit: 1 },
  back: { ios: "chevron.left", fallback: "chevron-left", fit: 1 },
  forward: { ios: "chevron.right", fallback: "chevron-right", fit: 1 },
  check: { ios: "checkmark", fallback: "check", fit: 1 },
  send: { ios: "arrow.up", fallback: "arrow-up", fit: 1 },
  system: { ios: "clock.badge.exclamationmark.fill", fallback: "clock-alert", fit: 1.1 },
  add: { ios: "plus", fallback: "plus", fit: 1 },
  more: { ios: "ellipsis", fallback: "dots-horizontal", fit: 1 },
  filter: { ios: "line.3.horizontal.decrease", fallback: "filter-variant", fit: 1 },
  tabBoard: { ios: "square.grid.2x2", fallback: "view-dashboard-outline", fit: 1 },
  tabBoardOn: { ios: "square.grid.2x2.fill", fallback: "view-dashboard", fit: 1 },
  tabTasks: { ios: "list.clipboard", fallback: "clipboard-check-outline", fit: 1 },
  tabTasksOn: { ios: "list.clipboard.fill", fallback: "clipboard-check", fit: 1 },
  tabTalks: { ios: "text.bubble", fallback: "message-text-outline", fit: 1 },
  tabTalksOn: { ios: "text.bubble.fill", fallback: "message-text", fit: 1 },
  tabLogs: { ios: "book", fallback: "book-open-variant-outline", fit: 1 },
  tabLogsOn: { ios: "book.fill", fallback: "book-open-variant", fit: 1 },
  tabProfile: { ios: "person.crop.circle", fallback: "account-circle-outline", fit: 1 },
  tabProfileOn: { ios: "person.crop.circle.fill", fallback: "account-circle", fit: 1 },
  settings: { ios: "gearshape", fallback: "cog-outline", fit: 1.1 },
  // Plain outlines, for rows and headers.
  password: { ios: "lock", fallback: "lock-outline", fit: 1 },
  phone: { ios: "iphone", fallback: "cellphone", fit: 1.05 },
  sun: { ios: "sun.max", fallback: "white-balance-sunny", fit: 1.05 },
  data: { ios: "internaldrive", fallback: "database-outline", fit: 1.1 },
  eye: { ios: "eye", fallback: "eye-outline", fit: 1.1 },
  eyeOff: { ios: "eye.slash", fallback: "eye-off-outline", fit: 1.1 },
  share: { ios: "square.and.arrow.up", fallback: "share-variant-outline", fit: 1 },
  copy: { ios: "doc.on.doc", fallback: "content-copy", fit: 1 },
  renew: { ios: "arrow.clockwise", fallback: "refresh", fit: 1 },
  problem: { ios: "exclamationmark", fallback: "exclamation-thick", fit: 1 },
  feedback: { ios: "exclamationmark.bubble", fallback: "message-alert-outline", fit: 1.05 },
  help: { ios: "questionmark.circle", fallback: "help-circle-outline", fit: 1.05 },
  info: { ios: "info.circle", fallback: "information-outline", fit: 1.05 },
  camera: { ios: "camera", fallback: "camera-outline", fit: 1.1 },
  photo: { ios: "photo", fallback: "image-outline", fit: 1.1 },
  trash: { ios: "trash", fallback: "trash-can-outline", fit: 1 },
  down: { ios: "chevron.down", fallback: "chevron-down", fit: 1 },
  moon: { ios: "moon", fallback: "weather-night", fit: 1 },
  bell: { ios: "bell", fallback: "bell-outline", fit: 1 },
  lateLine: { ios: "exclamationmark.triangle", fallback: "alert-outline", fit: 1 },
  waitingLine: { ios: "tray", fallback: "inbox-outline", fit: 1.05 },
  account: { ios: "person", fallback: "account-outline", fit: 1 },
  people: { ios: "person.2", fallback: "account-group-outline", fit: 1.2 },
  rules: { ios: "slider.horizontal.3", fallback: "tune-variant", fit: 1.1 },
  write: { ios: "square.and.pencil", fallback: "square-edit-outline", fit: 1.05 },
  signOut: { ios: "rectangle.portrait.and.arrow.right", fallback: "logout", fit: 1.05 },
  addAccount: { ios: "person.badge.plus", fallback: "account-plus-outline", fit: 1.1 },
  makeAdmin: { ios: "person.badge.shield.checkmark", fallback: "shield-account-outline", fit: 1.1 },
  teams: { ios: "building.2", fallback: "office-building-outline", fit: 1.1 },
  mail: { ios: "envelope", fallback: "email-outline", fit: 1.1 },
  pause: { ios: "pause.circle", fallback: "pause-circle-outline", fit: 1.05 },
  start: { ios: "play.circle", fallback: "play-circle-outline", fit: 1.05 },
  head: { ios: "person.badge.key", fallback: "account-key-outline", fit: 1.1 },
  copyOut: { ios: "square.and.arrow.down", fallback: "download-outline", fit: 1.05 },
  notes: { ios: "note.text", fallback: "note-text-outline", fit: 1.05 },
  search: { ios: "magnifyingglass", fallback: "magnify", fit: 1 },
  mic: { ios: "mic", fallback: "microphone-outline", fit: 1.1 },
  micOn: { ios: "mic.fill", fallback: "microphone", fit: 1.1 },
  play: { ios: "play.fill", fallback: "play", fit: 1 },
  file: { ios: "doc", fallback: "file-document-outline", fit: 1.05 },
  poll: { ios: "chart.bar.xaxis", fallback: "poll", fit: 1.1 },
  thread: { ios: "bubble.left.and.bubble.right", fallback: "forum-outline", fit: 1.15 },
  unpin: { ios: "pin.slash", fallback: "pin-off-outline", fit: 1.05 },
  pin: { ios: "pin.fill", fallback: "pin", fit: 1 },
  bellOff: { ios: "bell.slash", fallback: "bell-off-outline", fit: 1.05 },
  reply: { ios: "arrowshape.turn.up.left", fallback: "reply-outline", fit: 1.05 },
  call: { ios: "phone", fallback: "phone-outline", fit: 1 },
  video: { ios: "video", fallback: "video-outline", fit: 1.1 },
  invite: { ios: "envelope.fill", fallback: "email", fit: 1.1 },
} as const satisfies Record<string, SymbolSpec>;

/** The icon occupies a `size` square, like SwiftUI's font-sized Image. Decorative: hidden from screen readers. */
export function Sym({
  symbol,
  size,
  color,
  weight,
}: {
  symbol: SymbolSpec;
  size: number;
  color: string;
  weight?: SymbolViewProps["weight"];
}): JSX.Element {
  if (Platform.OS === "ios") {
    return (
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
      >
        <SymbolView name={symbol.ios} size={size * symbol.fit} tintColor={color} weight={weight} />
      </View>
    );
  }
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      <MaterialCommunityIcons name={symbol.fallback} size={size} color={color} />
    </View>
  );
}
