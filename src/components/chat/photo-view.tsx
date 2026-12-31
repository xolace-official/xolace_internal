import type { JSX } from "react";
import { Image, Modal, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RoundButton } from "@/components/ui/round-button";
import { symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";

/** A photo from a chat, all of it, filling the screen (on iPhone, pinch to look closer). */
export function PhotoView({ uri, onClose }: { uri: string; onClose: () => void }): JSX.Element {
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <ScrollView
          maximumZoomScale={4}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          <Image
            accessible
            accessibilityLabel="Photo"
            source={{ uri }}
            resizeMode="contain"
            style={{ width, height }}
          />
        </ScrollView>
        <View style={{ position: "absolute", top: insets.top + 8, right: 20 }}>
          <RoundButton symbol={symbols.close} label="Close the photo" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
