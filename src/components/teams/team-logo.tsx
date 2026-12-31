import { useState, type JSX } from "react";
import { Image, Text, View } from "react-native";

import { fonts, usePageColors } from "@/components/ui/theme";
import { initials } from "@/lib/initials";

/** A team's logo in a rounded square, or its initials until it has one. In Chats it's a circle, as in WhatsApp (`isRound`). */
export function TeamLogo({
  name,
  logo,
  size,
  dim = false,
  isRound = false,
}: {
  name: string;
  logo: string | null;
  size: number;
  dim?: boolean;
  isRound?: boolean;
}): JSX.Element {
  const c = usePageColors();
  // A logo that can't load (offline, say) gives way to the initials under it.
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: isRound ? size / 2 : Math.round(size * 0.3),
        borderCurve: "continuous",
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.text,
        opacity: dim ? 0.45 : 1,
      }}
    >
      <Text
        maxFontSizeMultiplier={1.2}
        style={{ fontFamily: fonts.bold, fontSize: size * 0.34, color: c.page }}
      >
        {initials(name)}
      </Text>
      {logo !== null && logo !== failed ? (
        <Image
          accessible={false}
          source={{ uri: logo }}
          resizeMode="cover"
          resizeMethod="resize"
          onError={() => setFailed(logo)}
          style={{ position: "absolute", width: size, height: size }}
        />
      ) : null}
    </View>
  );
}
