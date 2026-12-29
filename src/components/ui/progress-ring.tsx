import type { JSX } from "react";
import { Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { clampPercent } from "./progress-bar";
import { fonts, usePageColors } from "./theme";

/** A small ring filled `percent` of the way round, with the number inside. */
export function ProgressRing({
  percent,
  color,
  size = 46,
}: {
  percent: number;
  color: string;
  size?: number;
}): JSX.Element {
  const c = usePageColors();
  const value = clampPercent(percent);
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg
        width={size}
        height={size}
        style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}
      >
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={c.panelHigh}
          strokeWidth={stroke}
        />
        {value > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={[(length * value) / 100, length]}
          />
        ) : null}
      </Svg>
      <Text
        allowFontScaling={false}
        style={{ fontFamily: fonts.bold, fontSize: 11, color: c.text }}
      >
        {value}%
      </Text>
    </View>
  );
}
