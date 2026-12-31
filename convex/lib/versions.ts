/**
 * Version numbers, e.g. "1.2.3": big change, new feature, small fix (scripts/next-version.mjs).
 * Shared with the app.
 */
function parts(version: string): [number, number, number] | null {
  const found = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(version);
  return found === null ? null : [Number(found[1]), Number(found[2]), Number(found[3])];
}

export const isVersion = (version: string): boolean => parts(version) !== null;

/** Whether `a` came after `b`: 1.10.0 is newer than 1.9.4. False when either isn't a version. */
export function isNewer(a: string, b: string): boolean {
  const [x, y] = [parts(a), parts(b)];
  if (x === null || y === null) return false;
  const at = x.findIndex((n, i) => n !== y[i]);
  return at !== -1 && x[at] > y[at];
}
