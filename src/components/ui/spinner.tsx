import type { JSX } from "react";
import { ActivityIndicator } from "react-native";

import { usePageColors } from "./theme";

/** The phone's own spinner, in the text colour. */
export function Spinner(): JSX.Element {
  return <ActivityIndicator color={usePageColors().text} />;
}
