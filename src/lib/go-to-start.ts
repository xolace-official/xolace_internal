/** As much of the navigator's state as this needs (expo-router's own type is loose). */
type State = {
  key?: string;
  routeNames?: string[];
  routes: { name: string; state?: unknown }[];
};

/** The navigator that has `name` among its pages, looking down from the root. */
export function findNavigator(state: State | undefined, name: string): State | null {
  if (state === undefined) return null;
  if (state.routeNames?.includes(name) === true) return state;
  for (const route of state.routes) {
    const found = findNavigator(route.state as State | undefined, name);
    if (found !== null) return found;
  }
  return null;
}

/** Empties the app of the pages it had open and shows `name` (a group's first page) anew. */
export function goToStart(
  navigation: { getRootState: () => unknown; dispatch: (action: never) => void },
  name: "(app)" | "(auth)"
): void {
  const state = findNavigator(navigation.getRootState() as State | undefined, name);
  if (state === null) return;
  // A route without a key is given a new one, so everything in it is built again.
  navigation.dispatch({
    type: "RESET",
    target: state.key,
    payload: { ...state, index: 0, routes: [{ name }] },
  } as never);
}
