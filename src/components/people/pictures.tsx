import { useQuery } from "convex/react";
import { createContext, useContext, useMemo, type JSX, type ReactNode } from "react";

import { api } from "@convex/_generated/api";

const Pictures = createContext<ReadonlyMap<string, string>>(new Map());

/**
 * Everyone's profile pictures, for every circle in the app: `Avatar` looks its person up here, so
 * a new picture shows everywhere at once and no list has to carry it. By name, since that's what
 * every row has; if two people share a name neither's picture is used, and they keep initials.
 */
export function PicturesProvider({ children }: { children: ReactNode }): JSX.Element {
  return <PicturesOf people={useQuery(api.users.list)}>{children}</PicturesOf>;
}

/** The same for a list of people you have, e.g. a team's, for whoever runs Cadence. */
export function PicturesOf({
  people: team,
  children,
}: {
  people: readonly { name: string; picture: string | null }[] | undefined;
  children: ReactNode;
}): JSX.Element {
  const pictures = useMemo(() => {
    const byName = new Map<string, string>();
    const shared = new Set<string>();
    const seen = new Set<string>();
    for (const { name, picture } of team ?? []) {
      if (seen.has(name)) shared.add(name);
      seen.add(name);
      if (picture !== null) byName.set(name, picture);
    }
    for (const name of shared) byName.delete(name);
    return byName;
  }, [team]);
  return <Pictures.Provider value={pictures}>{children}</Pictures.Provider>;
}

/** Only your own, for the pages before your team can be used (nobody else's can be read yet). */
export function OwnPictureProvider({
  user,
  children,
}: {
  user: { name: string; picture: string | null };
  children: ReactNode;
}): JSX.Element {
  const { name, picture } = user;
  const pictures = useMemo(
    () => new Map(picture === null ? [] : [[name, picture] as const]),
    [name, picture]
  );
  return <Pictures.Provider value={pictures}>{children}</Pictures.Provider>;
}

/** The address of someone's picture; undefined when they have none. */
export function usePicture(name: string | undefined): string | undefined {
  const pictures = useContext(Pictures);
  return name === undefined ? undefined : pictures.get(name);
}
