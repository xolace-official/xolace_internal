import { useIsFocused } from "expo-router";
import type { JSX, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useGoBack } from "@/components/ui/detail-page";
import { StatusBar } from "@/components/ui/status-bar";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

/** The bar over a chat, or a thread of one: back, whose it is and how they are now, and the calls. */
export function ChatBar({
  title,
  line,
  leading,
  hint,
  onPress,
  children,
}: {
  title: string;
  /** "online", "Ama is typing…". */
  line: string;
  leading?: ReactNode;
  hint?: string;
  onPress?: () => void;
  children?: ReactNode;
}): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const goBack = useGoBack();
  const isFocused = useIsFocused();
  return (
    <View
      style={{
        paddingTop: insets.top,
        backgroundColor: c.page,
        borderBottomWidth: 1,
        borderBottomColor: c.hairline,
      }}
    >
      {isFocused ? <StatusBar style={c.statusBar} /> : null}
      <View
        style={{
          height: 60,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingLeft: 6,
          paddingRight: 14,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={goBack}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Sym symbol={symbols.back} size={22} color={c.text} weight="semibold" />
        </Pressable>
        <Pressable
          accessibilityRole={onPress === undefined ? undefined : "button"}
          accessibilityLabel={`${title}, ${line}`}
          accessibilityHint={hint}
          disabled={onPress === undefined}
          onPress={onPress}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          {leading}
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={{ fontFamily: fonts.bold, fontSize: 17, color: c.text }}
            >
              {title}
            </Text>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={{
                fontFamily: fonts.medium,
                fontSize: 13,
                color: line.endsWith("typing…") ? c.primaryText : c.muted,
              }}
            >
              {line}
            </Text>
          </View>
        </Pressable>
        {children}
      </View>
    </View>
  );
}
