import { useState, type JSX } from "react";
import { Image, Text, View } from "react-native";

import { Sym, type SymbolSpec } from "@/components/ui/sym";
import { colors, fonts, usePageColors } from "@/components/ui/theme";
import { initials } from "@/lib/initials";

import { usePicture } from "./pictures";

/**
 * A person, everywhere: their picture, or their initials in a plain circle until they add one (or
 * an icon, for an invite). `primary` is
 * the pale blue one, for your own profile; `onPrimary` sits on the Board's blue week. The ring is
 * the page's colour, so overlapping circles read as separate.
 */
export function Avatar({
  size,
  name,
  symbol,
  isAdmin = false,
  dim = false,
  tone = "neutral",
}: {
  size: number;
  /** Shows their picture, or their initials. */
  name?: string;
  /** Shows an icon instead (e.g. an envelope for an invite). */
  symbol?: SymbolSpec;
  isAdmin?: boolean;
  dim?: boolean;
  tone?: "neutral" | "primary" | "onPrimary";
}): JSX.Element {
  const c = usePageColors();
  const picture = usePicture(symbol === undefined ? name : undefined);
  // A picture that can't load (offline, say) gives way to the initials under it.
  const [failed, setFailed] = useState<string | null>(null);
  const [fill, ink] = {
    neutral: [c.panelHigh, c.text],
    primary: [c.primarySoft, c.primaryText],
    onPrimary: [c.onPrimary, colors.ink],
  }[tone];
  return (
    <View style={{ width: size, height: size, opacity: dim ? 0.45 : 1 }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 999,
          backgroundColor: fill,
          borderWidth: 2,
          borderColor: tone === "onPrimary" ? c.onPrimary : c.page,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {symbol !== undefined ? (
          <Sym symbol={symbol} size={size * 0.4} color={ink} />
        ) : (
          <Text
            maxFontSizeMultiplier={1.2}
            style={{ fontFamily: fonts.extraBold, fontSize: size * 0.32, color: ink }}
          >
            {initials(name ?? "")}
          </Text>
        )}
        {picture !== undefined && picture !== failed ? (
          <Image
            accessible={false}
            source={{ uri: picture }}
            resizeMode="cover"
            // Android: shrink big photos as they load, not after.
            resizeMethod="resize"
            onError={() => setFailed(picture)}
            style={{
              position: "absolute",
              width: size - 4,
              height: size - 4,
              borderRadius: size / 2,
            }}
          />
        ) : null}
      </View>
      {isAdmin ? (
        <View
          style={{
            position: "absolute",
            bottom: -size * 0.12,
            alignSelf: "center",
            borderRadius: 999,
            borderWidth: 2,
            // the panel's colour, so the tag reads as cut out of the ring
            borderColor: c.panel,
            backgroundColor: c.text,
            paddingHorizontal: 6,
            paddingVertical: 1,
          }}
        >
          <Text
            maxFontSizeMultiplier={1.2}
            style={{ fontFamily: fonts.bold, fontSize: 9, color: c.page }}
          >
            Admin
          </Text>
        </View>
      ) : null}
    </View>
  );
}
