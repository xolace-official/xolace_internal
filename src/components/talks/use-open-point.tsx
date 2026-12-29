import { useRouter } from "expo-router";
import { useRef, useState, type JSX } from "react";

import type { TalkPoint } from "./point-lines";
import { PointSheet } from "./point-sheet";

/**
 * Tapping a point, on the Talks tab and on a talk's page alike: one that became a task opens the
 * task; any other opens its card (`sheet`, to put on the page).
 */
export function useOpenPoint(): { open: (point: TalkPoint) => void; sheet: JSX.Element | null } {
  const router = useRouter();
  const [opened, setOpened] = useState<TalkPoint | null>(null);
  const makesTask = useRef(false);
  return {
    open: (point) => {
      if (point.task !== null) {
        router.push({ pathname: "/tasks/[taskId]", params: { taskId: point.task._id } });
      } else setOpened(point);
    },
    sheet:
      opened === null ? null : (
        <PointSheet
          key={opened._id}
          point={opened}
          onMakeTask={() => {
            makesTask.current = true;
          }}
          onClose={() => {
            const makes = makesTask.current;
            makesTask.current = false;
            setOpened(null);
            // A form is a card of its own: let this one leave the screen first.
            if (makes) {
              setTimeout(
                () =>
                  router.push({
                    pathname: "/tasks/new",
                    params: {
                      pointId: opened._id,
                      title: opened.text,
                      ...(opened.forUserId !== undefined ? { ownerId: opened.forUserId } : {}),
                    },
                  }),
                60
              );
            }
          }}
        />
      ),
  };
}
