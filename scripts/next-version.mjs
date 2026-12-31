// The next version number, before a build or an over-the-air update goes out:
//
//   bun run next-version big       1.4.2 -> 2.0.0   Cadence changed completely
//   bun run next-version feature   1.4.2 -> 1.5.0   something new
//   bun run next-version small     1.4.2 -> 1.4.3   a fix or a small change
//
// Add --build when phones need a new build for it (a package with native code, an Expo SDK upgrade,
// icons, permissions, app.json settings). That moves `runtimeVersion` too, so the updates sent after
// it never reach an older build, which they could crash. Without --build it stays, and every build
// out there keeps getting updates.
import { readFileSync, writeFileSync } from "node:fs";

const [kind] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const isBuild = process.argv.includes("--build");
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../app.json");
const current = JSON.parse(app).expo.version;
const [big, feature, small] = current.split(".").map(Number);
const next = {
  big: `${big + 1}.0.0`,
  feature: `${big}.${feature + 1}.0`,
  small: `${big}.${feature}.${small + 1}`,
}[kind];
if (next === undefined) {
  console.error(
    "Say what changed: big, feature or small (and --build if phones need a new build)."
  );
  process.exit(1);
}

/** Changes one line and leaves the rest of the file as it is. */
function set(text, key, value) {
  const line = new RegExp(`("${key}": )"[^"]*"`);
  if (!line.test(text)) throw new Error(`No "${key}" to change.`);
  return text.replace(line, `$1"${value}"`);
}
const changed = set(app, "version", next);
writeFileSync(
  new URL("../app.json", import.meta.url),
  isBuild ? set(changed, "runtimeVersion", next) : changed
);
writeFileSync(
  new URL("../package.json", import.meta.url),
  set(read("../package.json"), "version", next)
);
console.log(`${current} -> ${next}${isBuild ? ", for a new build" : ""}`);
