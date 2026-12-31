// Sends a version out to the team's phones, then tells the older ones it's there.
//
// Over the air (the app's code and pictures; nothing to install):
//   bun run send-update "Team chat, and feedback for several people"
// A new build, once it's on TestFlight or its file can be downloaded (nothing is sent, only said):
//   bun run send-update "…" --build --ios https://… --android https://…
// Add --must when everyone has to have it. Whoever runs Cadence can change that later (Settings →
// App versions). Add --try to see what it would do.
//
// Before it: bun run next-version, commit, and `bun x convex deploy` if the server changed.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CONVEX = fileURLToPath(new URL("../node_modules/convex/bin/main.js", import.meta.url));
const args = process.argv.slice(2);
const after = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const [notes] = args;
const isBuild = args.includes("--build");
const { version, runtimeVersion } = JSON.parse(
  readFileSync(new URL("../app.json", import.meta.url), "utf8")
).expo;

function stop(why) {
  console.error(why);
  process.exit(1);
}
/** Runs a command without a shell, so nothing in the words is ever read as part of it. */
function run(command, commandArgs, { quiet = false } = {}) {
  const done = spawnSync(command, commandArgs, {
    encoding: "utf8",
    stdio: quiet ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (done.status !== 0) stop(`Stopped: ${command} ${commandArgs.slice(0, 4).join(" ")} failed.`);
  return done.stdout ?? "";
}
/** Straight to Convex's own command: on Windows `bun x` splits words with spaces in them. */
const server = (name, input, options) =>
  run(process.execPath, [CONVEX, "run", "--prod", name, JSON.stringify(input)], options);

if (notes === undefined || notes.startsWith("--") || notes.trim() === "") {
  stop('Say what\'s new, for people to read: bun run send-update "Team chat"');
}
if (isBuild && after("--ios") === undefined && after("--android") === undefined) {
  stop("Say where to get the build: --ios https://… and/or --android https://…");
}
// An update takes the whole folder with it, so nothing unfinished may be lying in it.
if (!isBuild && run("git", ["status", "--porcelain"], { quiet: true }).trim() !== "") {
  stop("Some changes aren't committed, and they would go out too. Commit them first.");
}
if (args.includes("--try")) {
  console.log(
    `Would ${isBuild ? "announce the build of" : "send"} ${version} (builds ${runtimeVersion})` +
      `${args.includes("--must") ? ", which everyone must have" : ""}: ${notes}`
  );
  process.exit(0);
}

// Asked first: a version that can't be announced must not go out.
const problem = JSON.parse(server("releases:check", { version }, { quiet: true }).trim() || "null");
if (problem !== null) stop(`${problem} Run: bun run next-version small`);

if (!isBuild) {
  const target = ["--channel", "production", "--environment", "production"];
  run("bun", ["x", "eas-cli", "update", ...target, "--message", version]);
}
server("releases:announce", {
  version,
  notes,
  runtimeVersion,
  isRequired: args.includes("--must"),
  iosUrl: after("--ios"),
  androidUrl: after("--android"),
});
