import { useMutation } from "convex/react";
import { useState, type JSX } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { Access, AccessArea } from "@convex/lib/access";

import { SaveSheet } from "@/components/ui/save-sheet";
import { SelectList } from "@/components/ui/select-list";
import { SheetScrollView } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useSignedInUser } from "@/lib/use-current-user";

import { ACCESS_WORDS, levelsToGive } from "./access-words";

/** Someone's level in one part of Cadence. Only levels you have yourself are offered. */
export function AccessSheet<A extends AccessArea>({
  area,
  person,
  onClose,
}: {
  area: A;
  person: { _id: Id<"users">; name: string; can: Access };
  onClose: () => void;
}): JSX.Element {
  const me = useSignedInUser();
  const setAccess = useMutation(api.users.setAccess);
  const toast = useToast();
  // Kept as it was when opened, so the sheet doesn't change under them.
  const [current] = useState<Access[A]>(person.can[area]);
  const [level, setLevel] = useState<Access[A]>(current);
  const words = ACCESS_WORDS[area];
  const first = person.name.trim().split(/\s+/)[0] ?? person.name;
  return (
    <SaveSheet
      title={words.title}
      note={`What ${first} can do`}
      isChanged={level !== current}
      onSave={async () => {
        await setAccess({ userId: person._id, access: { [area]: level } });
        toast(`Changed what ${first} can do`);
      }}
      onClose={onClose}
    >
      <SheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8 }}>
        <SelectList
          label={words.title}
          options={levelsToGive(area, me.can).map((value) => ({
            value,
            label: words.levels[value].label,
            description: words.levels[value].about,
          }))}
          selected={[level]}
          onPick={setLevel}
        />
      </SheetScrollView>
    </SaveSheet>
  );
}
