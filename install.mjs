/**
 * install — copy this kit into another project's .claude/ directory.
 *
 *   node install.mjs <project-dir> [--dry-run]
 *
 * Two rules, because the target is somebody else's working setup:
 *
 * 1. A file that already exists is never overwritten. It is skipped and
 *    listed, since the user may have edited it on purpose.
 * 2. settings.json is merged, never replaced. It usually holds permissions and
 *    other hooks. The original is copied to settings.json.bak-<timestamp> and
 *    checked byte for byte before anything is written. If it is not valid
 *    JSON, nothing is written at all.
 *
 * Running it twice changes nothing the second time: a hook whose script is
 * already referenced in that event is not added again.
 *
 * Everything is planned first (including parsing settings.json) and only then
 * written, so a failure in the plan leaves the project untouched.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const kit = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const rest = args.filter((a) => a !== "--dry-run");

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

if (rest.length !== 1 || rest[0].startsWith("--")) {
  fail("Usage: node install.mjs <project-dir> [--dry-run]");
}
const project = path.resolve(rest[0]);
if (!fs.existsSync(project) || !fs.statSync(project).isDirectory()) {
  fail(`Project directory not found: ${project}`);
}

// Not fs.readdirSync(dir, { recursive }): Node 18 before 18.17 ignores it.
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );

// --- files ------------------------------------------------------------------
const sources = [
  ...["hooks", "agents", "commands"].flatMap((d) =>
    fs.readdirSync(path.join(kit, d)).filter((f) => /\.(mjs|md)$/.test(f)).map((f) => path.join(kit, d, f)),
  ),
  ...walk(path.join(kit, "skills")),
];
const files = sources.map((src) => {
  const dest = path.join(project, ".claude", path.relative(kit, src));
  return { src, dest, skip: fs.existsSync(dest) };
});

// --- settings ---------------------------------------------------------------
const ours = JSON.parse(fs.readFileSync(path.join(kit, "settings.json.example"), "utf8")).hooks;
const settingsPath = path.join(project, ".claude", "settings.json");
let original = null;
let settings = {};
if (fs.existsSync(settingsPath)) {
  original = fs.readFileSync(settingsPath);
  try {
    settings = JSON.parse(original.toString("utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    fail(`${settingsPath} is not valid JSON (${error.message}). Nothing was written. Fix it or merge the hooks by hand.`);
  }
  if (settings === null || typeof settings !== "object" || Array.isArray(settings)) {
    fail(`${settingsPath} is not a JSON object. Nothing was written.`);
  }
}
if (settings.hooks !== undefined && (typeof settings.hooks !== "object" || settings.hooks === null || Array.isArray(settings.hooks))) {
  fail(`"hooks" in ${settingsPath} is not an object. Nothing was written.`);
}

const added = [];
for (const [event, groups] of Object.entries(ours)) {
  const current = settings.hooks?.[event] ?? [];
  if (!Array.isArray(current)) fail(`"hooks.${event}" in ${settingsPath} is not an array. Nothing was written.`);
  const seen = JSON.stringify(current);
  for (const group of groups) {
    // Match on the script's file name, so a hook installed by hand with a
    // different path or in command form still counts as present.
    const hooks = group.hooks.filter((h) => !seen.includes(path.basename(h.args[0])));
    if (hooks.length === 0) continue;
    current.push({ ...group, hooks });
    added.push(...hooks.map((h) => `${event}: ${path.basename(h.args[0])}`));
  }
  if (current.length) (settings.hooks ??= {})[event] = current;
}

const stamp = new Date().toISOString().replace(/\D/g, "").replace(/^(\d{8})(\d{6}).*/, "$1-$2");
const backupPath = original && added.length ? `${settingsPath}.bak-${stamp}` : null;

// --- report the plan --------------------------------------------------------
const rel = (p) => path.relative(project, p).split(path.sep).join("/");
for (const f of files) console.log(`${f.skip ? "skip " : "copy "} ${rel(f.dest)}${f.skip ? "  (already exists, left alone)" : ""}`);
console.log(
  !added.length
    ? "settings: already has every hook, no change"
    : `settings: ${original ? "merge into existing" : "create"} .claude/settings.json (${added.join(", ")})`,
);
if (backupPath) console.log(`backup:   ${rel(backupPath)}`);

if (dryRun) {
  console.log("\nDry run: nothing was written.");
  process.exit(0);
}

// --- write ------------------------------------------------------------------
for (const f of files.filter((f) => !f.skip)) {
  fs.mkdirSync(path.dirname(f.dest), { recursive: true });
  fs.copyFileSync(f.src, f.dest, fs.constants.COPYFILE_EXCL);
}
if (added.length) {
  if (backupPath) {
    fs.writeFileSync(backupPath, original, { flag: "wx" });
    if (!fs.readFileSync(backupPath).equals(original)) fail(`Backup ${backupPath} does not match the original. settings.json was not touched.`);
  }
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  fs.writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
}

const copied = files.filter((f) => !f.skip).length;
console.log(`\nCopied ${copied}, skipped ${files.length - copied}. Settings: ${added.length ? (original ? "merged" : "created") : "unchanged"}.`);
console.log("Hooks run automatically on matching tool calls. Read each one in .claude/hooks/ before you rely on it.");
console.log("Restart Claude Code (or start a new session) so the hooks load.");
