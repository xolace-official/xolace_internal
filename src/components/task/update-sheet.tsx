import { useMutation } from "convex/react";
import { useState, type JSX } from "react";

import { api } from "@convex/_generated/api";
import type { OwnerStatus, TaskStatus } from "@convex/lib/validators";
import { OWNER_STATUSES } from "@convex/lib/validators";
import type { TaskView } from "@convex/lib/views";

import { Field, FieldFrame } from "@/components/planning/field";
import { SelectList } from "@/components/ui/select-list";
import { SaveSheet } from "@/components/ui/save-sheet";
import { SheetScrollView } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { TASK_STATUS_LABELS } from "@/constants/labels";

import { ProgressSlider } from "./progress-slider";

function asOwnerStatus(status: TaskStatus): OwnerStatus {
  return (OWNER_STATUSES as readonly TaskStatus[]).includes(status)
    ? (status as OwnerStatus)
    : "in_progress"; // sent back with changes requested: back to work
}

/**
 * The owner's update on their task, in a card over the page: its status (to do, in progress,
 * blocked), its progress on a drag bar, and a note, needed when marking it blocked. Posted
 * together as one update (tasks.postUpdate), which shows in the task's history.
 */
export function UpdateSheet({
  task,
  onClose,
}: {
  task: TaskView;
  onClose: () => void;
}): JSX.Element {
  const postUpdate = useMutation(api.tasks.postUpdate);
  const toast = useToast();
  const [status, setStatus] = useState<OwnerStatus>(asOwnerStatus(task.status));
  const [progress, setProgress] = useState(task.progress);
  const [note, setNote] = useState("");

  const isBlocking = status === "blocked" && task.status !== "blocked";
  const changed = status !== task.status || progress !== task.progress || note.trim() !== "";

  return (
    <SaveSheet
      title="Update this task"
      note="Everyone sees it in the task's history."
      isChanged={changed}
      problem={
        isBlocking && note.trim() === "" ? "Say what's blocking it, so the team can help." : null
      }
      saveLabel="Post update"
      onSave={async () => {
        await postUpdate({ taskId: task._id, status, progress, note });
        toast("Update posted");
      }}
      onClose={onClose}
    >
      <SheetScrollView
        contentContainerStyle={{ gap: 20, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}
      >
        <FieldFrame label="Status" hasLine={false}>
          <SelectList
            label="Status"
            options={OWNER_STATUSES.map((option) => ({
              value: option,
              label: TASK_STATUS_LABELS[option],
            }))}
            selected={[status]}
            onPick={setStatus}
          />
        </FieldFrame>

        <ProgressSlider value={progress} onChange={setProgress} />

        <Field
          label={status === "blocked" ? "What's in the way?" : "Note (optional)"}
          value={note}
          onChangeText={setNote}
          placeholder={
            status === "blocked"
              ? "e.g. Waiting for the API keys"
              : "e.g. Two of three screens done"
          }
          multiline
          maxLength={1000}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
