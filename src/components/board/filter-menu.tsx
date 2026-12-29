import { useState, type JSX } from "react";
import { Pressable, Text } from "react-native";

import type { Id } from "@convex/_generated/dataModel";

import { Avatar } from "@/components/people/avatar";
import { MenuRow, PopupMenu } from "@/components/ui/popup-menu";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";

import { NO_FILTER, STATUS_FILTERS, type BoardFilter } from "./board-filter";

/** The menu's first list, or the choices behind one of its rows. */
type Level = "start" | "person" | "status" | "shipped";

/** Shipped features listed; the menu isn't a place for a long list. */
const SHIPPED_SHOWN = 8;

type FilterMenuProps = {
  filter: BoardFilter;
  onChange: (filter: BoardFilter) => void;
  people: readonly { _id: Id<"users">; name: string }[];
  /** Shipped features leave the Board; the menu is the way back to them. */
  shipped: readonly { _id: string; title: string }[];
  onOpenFeature: (id: string) => void;
};

/** What the filter's button says: "Kojo, Blocked", or nothing chosen. */
function chosenWords({ filter, people }: Pick<FilterMenuProps, "filter" | "people">) {
  return {
    person: people.find((p) => p._id === filter.ownerId)?.name.split(" ")[0],
    status: STATUS_FILTERS.find((option) => option.key === filter.status)?.label,
  };
}

/** The features' filter: a menu that pops out of its button, which then says what's chosen. */
export function FilterMenu(props: FilterMenuProps): JSX.Element {
  const c = usePageColors();
  const { person, status } = chosenWords(props);
  const chosen = [person, status].filter((word) => word !== undefined).join(", ");
  const isOn = chosen !== "";
  const ink = isOn ? c.page : c.text;
  return (
    <PopupMenu
      trigger={(open) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isOn ? `Filter: ${chosen}` : "Filter"}
          onPress={open}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            minHeight: 44,
            maxWidth: 220,
            paddingHorizontal: 16,
            borderRadius: 22,
            backgroundColor: isOn ? c.text : c.panel,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text
            numberOfLines={1}
            style={{ flexShrink: 1, fontFamily: fonts.semibold, fontSize: 14, color: ink }}
          >
            {isOn ? chosen : "Filter"}
          </Text>
          <Sym symbol={symbols.filter} size={15} color={ink} weight="semibold" />
        </Pressable>
      )}
    >
      {(close) => <Choices {...props} close={close} />}
    </PopupMenu>
  );
}

/** The menu's rows. Mounted with the menu, so it always opens on its first list. */
function Choices({
  filter,
  onChange,
  people,
  shipped,
  onOpenFeature,
  close,
}: FilterMenuProps & { close: () => void }): JSX.Element {
  const [level, setLevel] = useState<Level>("start");
  const { person, status } = chosenWords({ filter, people });
  const choose = (next: BoardFilter) => {
    onChange(next);
    close();
  };

  if (level === "person") {
    return (
      <>
        <MenuRow isBack label="Person" onPress={() => setLevel("start")} />
        <MenuRow
          label="Everyone"
          isChosen={filter.ownerId === null}
          onPress={() => choose({ ...filter, ownerId: null })}
        />
        {people.map((p) => (
          <MenuRow
            key={p._id}
            label={p.name}
            leading={<Avatar size={28} name={p.name} />}
            isChosen={filter.ownerId === p._id}
            onPress={() => choose({ ...filter, ownerId: p._id })}
          />
        ))}
      </>
    );
  }
  if (level === "status") {
    return (
      <>
        <MenuRow isBack label="Status" onPress={() => setLevel("start")} />
        <MenuRow
          label="Any"
          isChosen={filter.status === null}
          onPress={() => choose({ ...filter, status: null })}
        />
        {STATUS_FILTERS.map((option) => (
          <MenuRow
            key={option.key}
            label={option.label}
            isChosen={filter.status === option.key}
            onPress={() => choose({ ...filter, status: option.key })}
          />
        ))}
      </>
    );
  }
  if (level === "shipped") {
    return (
      <>
        <MenuRow isBack label="Shipped" onPress={() => setLevel("start")} />
        {shipped.slice(0, SHIPPED_SHOWN).map((feature) => (
          <MenuRow
            key={feature._id}
            label={feature.title}
            onPress={() => {
              close();
              onOpenFeature(feature._id);
            }}
          />
        ))}
      </>
    );
  }
  return (
    <>
      <MenuRow
        leadsOn
        label="Person"
        value={person ?? "Everyone"}
        onPress={() => setLevel("person")}
      />
      <MenuRow leadsOn label="Status" value={status ?? "Any"} onPress={() => setLevel("status")} />
      {shipped.length > 0 ? (
        <MenuRow
          leadsOn
          label="Shipped"
          value={String(shipped.length)}
          onPress={() => setLevel("shipped")}
        />
      ) : null}
      {person !== undefined || status !== undefined ? (
        <MenuRow isDanger label="Clear filter" onPress={() => choose(NO_FILTER)} />
      ) : null}
    </>
  );
}
