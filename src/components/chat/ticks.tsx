import type { JSX } from "react";
import Svg, { Circle, Path } from "react-native-svg";

import { Sym, symbols } from "@/components/ui/sym";
import { useChatColors, usePageColors } from "@/components/ui/theme";

import type { Receipt } from "./feed";

export const RECEIPT_WORDS: Record<Receipt, string> = {
  sending: "sending",
  failed: "not sent",
  sent: "sent",
  delivered: "delivered",
  read: "read",
};

/** On your own messages: a clock, one tick once it's sent, two once it has arrived, coloured once read. */
export function Ticks({ receipt, color }: { receipt: Receipt; color: string }): JSX.Element {
  const { read } = useChatColors();
  const { danger } = usePageColors();
  if (receipt === "failed") return <Sym symbol={symbols.overdue} size={14} color={danger} />;
  const line = {
    fill: "none",
    stroke: receipt === "read" ? read : color,
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <Svg width={17} height={11} viewBox="0 0 17 11">
      {receipt === "sending" ? (
        <>
          <Circle cx={11} cy={5.5} r={4.3} {...line} strokeWidth={1.2} />
          <Path d="M11 3v2.6l1.6 1" {...line} strokeWidth={1.2} />
        </>
      ) : receipt === "sent" ? (
        <Path d="M5 6l3 3.4L14 1.6" {...line} />
      ) : (
        <>
          <Path d="M1 6l3 3.4L10 1.6" {...line} />
          <Path d="M7.4 8.6l.8.8L15 1.6" {...line} />
        </>
      )}
    </Svg>
  );
}
