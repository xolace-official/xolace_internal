import { useMutation, useQuery } from "convex/react";
import { useState, type JSX } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { ActivityRow } from "@/components/activity/activity-row";
import { Section } from "@/components/ui/section";
import { SeeAll } from "@/components/ui/see-all";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { getErrorMessage } from "@/lib/errors";
import { useToast } from "@/components/ui/toast";
import { useAnnounce } from "@/lib/use-announce";
import { useNow } from "@/lib/use-now";

const FIRST = 4;

/**
 * A task's history: everything that happened to it (created, updates, extension requests and
 * decisions, overdue, comments), newest first, with a box to comment at the top. Anyone can
 * comment, except on a declined proposal. Comments can't be edited or deleted.
 */
export function TaskHistory({
  taskId,
  canComment,
}: {
  taskId: Id<"tasks">;
  canComment: boolean;
}): JSX.Element {
  const c = usePageColors();
  const now = useNow();
  const items = useQuery(api.activity.forTask, { taskId });
  const addComment = useMutation(api.comments.add);
  const toast = useToast();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  useAnnounce(error);

  async function send() {
    if (body.trim() === "" || sending) return;
    setError(null);
    setSending(true);
    try {
      await addComment({ taskId, body });
      setBody("");
      toast("Comment posted");
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't post your comment. Try again."));
    } finally {
      setSending(false);
    }
  }

  const shown = items === undefined ? [] : showAll ? items : items.slice(0, FIRST);
  const canSend = body.trim() !== "" && !sending;

  return (
    <Section
      title="Comments and history"
      aside={items !== undefined && items.length > 0 ? String(items.length) : undefined}
    >
      {canComment ? (
        <View style={{ gap: 6 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 8,
              borderRadius: 27,
              borderWidth: 1,
              borderColor: c.hairline,
              backgroundColor: c.field,
              paddingLeft: 16,
              paddingRight: 4,
              paddingVertical: 4,
            }}
          >
            <TextInput
              accessibilityLabel="Add a comment"
              value={body}
              onChangeText={setBody}
              placeholder="Add a comment"
              placeholderTextColor={c.placeholder}
              selectionColor={c.text}
              cursorColor={c.text}
              multiline
              maxLength={2000}
              style={{
                flex: 1,
                minHeight: 44,
                maxHeight: 140,
                paddingVertical: 12,
                fontFamily: fonts.medium,
                fontSize: 15,
                color: c.fieldText,
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Post comment"
              accessibilityState={{ disabled: !canSend, busy: sending }}
              disabled={!canSend}
              onPress={() => void send()}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 999,
                backgroundColor: c.text,
                alignItems: "center",
                justifyContent: "center",
                opacity: !canSend ? 0.35 : pressed ? 0.7 : 1,
              })}
            >
              {sending ? (
                <ActivityIndicator color={c.page} />
              ) : (
                <Sym symbol={symbols.send} size={18} color={c.page} weight="bold" />
              )}
            </Pressable>
          </View>
          {error !== null ? (
            <Text
              accessibilityRole="alert"
              style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.danger }}
            >
              {error}
            </Text>
          ) : null}
        </View>
      ) : null}

      {items === undefined ? (
        <ListSkeleton rows={3} />
      ) : items.length === 0 ? (
        <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>Nothing yet.</Text>
      ) : (
        <View>
          {shown.map((item, i) => (
            <ActivityRow key={item._id} item={item} inTask isFirst={i === 0} now={now} />
          ))}
          {items.length > FIRST ? (
            <SeeAll
              count={items.length}
              isOpen={showAll}
              onPress={() => setShowAll((all) => !all)}
            />
          ) : null}
        </View>
      )}
    </Section>
  );
}
