import type { JSX } from "react";
import { Text, View } from "react-native";

import { ListRow } from "@/components/ui/list-row";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

/**
 * A question and its answer under it, for Account and Team rules. Tap it to change the answer;
 * with nothing to tap it only says it (`isLocked` adds a small lock: nobody can change it).
 */
export function AnswerRow({
  question,
  answer,
  note,
  isEmpty = false,
  isLocked = false,
  isFirst = false,
  onPress,
}: {
  question: string;
  answer: string;
  /** Something worth knowing about the answer as it stands. */
  note?: string;
  /** Nothing written yet: the answer is only a suggestion. */
  isEmpty?: boolean;
  isLocked?: boolean;
  isFirst?: boolean;
  onPress?: () => void;
}): JSX.Element {
  const c = usePageColors();
  const small = { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: c.muted } as const;
  return (
    <ListRow
      leading={null}
      leadingWidth={0}
      accessibilityLabel={[`${question} ${answer}`, note].filter(Boolean).join(". ")}
      accessibilityHint={
        onPress !== undefined ? "Changes it" : isLocked ? "Can't be changed" : undefined
      }
      isFirst={isFirst}
      minHeight={70}
      onPress={onPress}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={small}>{question}</Text>
        <Text
          style={{
            fontFamily: fonts.semibold,
            fontSize: 17,
            lineHeight: 23,
            color: isEmpty ? c.muted : c.text,
          }}
        >
          {answer}
        </Text>
        {note !== undefined ? <Text style={small}>{note}</Text> : null}
      </View>
      {onPress !== undefined ? (
        <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />
      ) : isLocked ? (
        <Sym symbol={symbols.password} size={18} color={c.muted} weight="semibold" />
      ) : null}
    </ListRow>
  );
}
