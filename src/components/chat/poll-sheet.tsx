import { useState, type JSX } from "react";
import { Pressable, View } from "react-native";

import { CHAT_LIMITS } from "@convex/lib/constants";

import { Field, FieldFrame, FieldInput } from "@/components/planning/field";
import { SwitchRow } from "@/components/settings/setting-row";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SheetScrollView } from "@/components/ui/sheet";
import { Sym, symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";

/** A poll: a question, two to ten answers, and whether people may choose more than one. */
export function PollSheet({
  onAsk,
  onClose,
}: {
  onAsk: (question: string, options: readonly string[], isMany: boolean) => Promise<void>;
  onClose: () => void;
}): JSX.Element {
  const c = usePageColors();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<readonly string[]>(["", ""]);
  const [isMany, setIsMany] = useState(false);
  const given = options.map((option) => option.trim()).filter((option) => option !== "");
  const isTwice = new Set(given.map((option) => option.toLowerCase())).size < given.length;
  const problem =
    question.trim() === ""
      ? "Ask something."
      : given.length < 2
        ? "Give at least two answers."
        : isTwice
          ? "Two of the answers are the same."
          : null;

  function write(i: number, text: string) {
    const next = options.map((option, at) => (at === i ? text : option));
    // There's always an empty one to write the next answer in.
    if (next.at(-1) !== "" && next.length < CHAT_LIMITS.pollOptions) next.push("");
    setOptions(next);
  }

  return (
    <SaveSheet
      title="Ask the chat"
      saveLabel="Send poll"
      isChanged={question !== "" || given.length > 0}
      problem={problem}
      onSave={() => onAsk(question.trim(), given, isMany)}
      onClose={onClose}
    >
      <SheetScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 14, gap: 20 }}
      >
        <Field
          label="What do you want to know?"
          value={question}
          onChangeText={setQuestion}
          placeholder="e.g. When do we launch?"
          maxLength={CHAT_LIMITS.pollQuestion}
          autoFocus
        />
        <FieldFrame label="Answers to choose from" hasLine={false}>
          {options.map((option, i) => (
            <View
              key={i}
              style={{
                flexDirection: "row",
                alignItems: "center",
                borderBottomWidth: 1.5,
                borderBottomColor: c.hairline,
              }}
            >
              <FieldInput
                accessibilityLabel={`Answer ${i + 1}`}
                value={option}
                onChangeText={(text) => write(i, text)}
                placeholder={i < 2 ? `Answer ${i + 1}` : "Another answer"}
                maxLength={CHAT_LIMITS.pollOption}
                style={{ flex: 1 }}
              />
              {options.length > 2 && option !== "" ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove answer ${i + 1}`}
                  onPress={() => {
                    const left = options.filter((_, at) => at !== i);
                    if (left.at(-1) !== "") left.push("");
                    setOptions(left);
                  }}
                  style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                >
                  <Sym symbol={symbols.close} size={14} color={c.muted} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </FieldFrame>
        <SwitchRow
          symbol={symbols.poll}
          title="More than one answer"
          detail="People can choose several"
          isFirst
          isOn={isMany}
          onChange={setIsMany}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
