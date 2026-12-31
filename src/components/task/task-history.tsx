import { useMutation, useQuery } from "convex/react";
import { useState, type JSX } from "react";
import { Text, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { ActivityRow } from "@/components/activity/activity-row";
import { MessageBox } from "@/components/ui/message-box";
import { Section } from "@/components/ui/section";
import { SeeAll } from "@/components/ui/see-all";
import { ListSkeleton } from "@/components/ui/skeleton";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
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
  const [showAll, setShowAll] = useState(false);

  const shown = items === undefined ? [] : showAll ? items : items.slice(0, FIRST);

  return (
    <Section
      title="Comments and history"
      aside={items !== undefined && items.length > 0 ? String(items.length) : undefined}
    >
      {canComment ? (
        <MessageBox
          label="Add a comment"
          sendLabel="Post comment"
          maxLength={2000}
          onSend={async (body) => {
            await addComment({ taskId, body });
            toast("Comment posted");
          }}
        />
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
