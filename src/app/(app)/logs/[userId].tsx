import { useLocalSearchParams } from "expo-router";
import type { JSX } from "react";

import { PhonePersonLogs } from "@/components/logs/phone-person-logs";

/** One person's daily logs and missed weekdays. */
export default function PersonLogsScreen(): JSX.Element {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  return <PhonePersonLogs userId={userId} />;
}
