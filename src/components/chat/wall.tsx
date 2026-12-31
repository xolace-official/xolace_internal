import { useId, type JSX } from "react";
import { View } from "react-native";
import Svg, { Defs, Path, Pattern, Rect } from "react-native-svg";

import { useChatColors } from "@/components/ui/theme";

/** Bubbles, clocks, ticks, lists and pins: what the team does here, drawn once and repeated. */
const DRAWING =
  "M10 14h16v10H18l-5 4v-4h-3zM60 12a7 7 0 100 14 7 7 0 000-14M60 15v4l3 2M16 60l4 4 8-9M54 54h20M54 61h13M84 34l3 3 5-6M40 40a3 3 0 100 .1M40 82h12v-8M78 82a6 6 0 100 .1M8 88h8M36 6h6";
const TILE = 96;

/** The wall behind a chat. */
export function ChatWall(): JSX.Element {
  const { wall, drawing } = useChatColors();
  const id = useId().replace(/[^a-z0-9]/gi, "");
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: wall }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={TILE} height={TILE}>
            <Path
              d={DRAWING}
              fill="none"
              stroke={drawing}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
