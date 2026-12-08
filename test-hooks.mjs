/**
 * End-to-end assertion table for the hooks.
 *
 * Each case spawns the REAL hook script, pipes the JSON payload Claude Code
 * would send on stdin, and checks the exit code: 2 = BLOCK, 0 = ALLOW. Nothing
 * is extracted or eval'd, so what passes here is what runs in a session.
 *
 * The fake secrets are assembled from pieces so this file never contains a
 * contiguous key-shaped string — otherwise a secret scanner (including the
 * no-secrets hook, watching the write that created this file) would refuse it.
 * Same reason the old dangerous-command test built its literals from parts.
 *
 * The second half tests install.mjs against throwaway directories under the
 * OS temp dir, and checks that the plugin manifests parse and point at files
 * that exist.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const hook = (name) => path.join(root, "hooks", `${name}.mjs`);

const run = (name, payload) =>
  spawnSync(process.execPath, [hook(name)], {
    input: JSON.stringify(payload),
    encoding: "utf8",
  });

const bash = (command) => ["block-dangerous", { tool_name: "Bash", tool_input: { command } }];
const write = (file_path, content) => ["no-secrets", { tool_name: "Write", tool_input: { file_path, content } }];
const code = (content) => write("/proj/src/app.ts", content);

// --- fake secrets, built from pieces ---------------------------------------
const b64 = (object) => Buffer.from(JSON.stringify(object)).toString("base64url");
const jwt = (role) =>
  [b64({ alg: "HS256", typ: "JWT" }), b64({ iss: "supabase", ref: "abcdefghij", role }), "Zm9vYmFyYmF6cXV4Zm9vYmFy"].join(".");

const ANTHROPIC = "sk-" + "ant-api03-" + "Zq8vK2mXw9RtLp4NcJh7BdYf3GsAe6UoPi1";
const PLACEHOLDER = "sk-" + "ant-api03-REPLACE-ME-0000000000000000";
const OPENAI = "sk-" + "proj-" + "Ab3_dE5-gH7jK9mN1pQ3rS5tU7vW9xY1zA3bC5";
const AWS = "AKIA" + "Z7Q3M9V2X5B8K4N6";
const STRIPE_PUBLISHABLE = "pk_" + "live_" + "51Hq8vK2mXw9RtLp4NcJh7Bd";
const PRIVATE_KEY = "-----BEGIN " + "RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA\n";

// [hook, payload] = the call; then expected result and a note.
const cases = [
  // rm
  [...bash("rm -rf /"), "BLOCK", "root"],
  [...bash("rm -rf /*"), "BLOCK", "everything under root"],
  [...bash("rm -rf ~"), "BLOCK", "home"],
  [...bash("rm -rf ~/"), "BLOCK", "home, trailing slash"],
  [...bash("rm -rf ~/*"), "BLOCK", "everything under home"],
  [...bash("rm -rf ."), "BLOCK", "current dir"],
  [...bash("rm -rf ./"), "BLOCK", "current dir, trailing slash"],
  [...bash("rm -rf .."), "BLOCK", "parent dir"],
  [...bash("rm -rf ../"), "BLOCK", "parent dir, trailing slash"],
  [...bash("rm -rf *"), "BLOCK", "bare wildcard"],
  [...bash("rm -rf $HOME"), "BLOCK", "$HOME"],
  [...bash('rm -rf "$HOME"'), "BLOCK", "quoted $HOME"],
  [...bash("rm -rf ${HOME}"), "BLOCK", "braced HOME"],
  [...bash("rm -r -f /"), "BLOCK", "split flags"],
  [...bash("sudo rm -rf / --no-preserve-root"), "BLOCK", "sudo, extra flag after"],
  [...bash("rm -f /tmp/scratch.txt"), "ALLOW", "named absolute file (was a false positive)"],
  [...bash("rm -rf /var/log/app"), "ALLOW", "named deep path"],
  [...bash("rm -rf node_modules"), "ALLOW", "named directory"],
  [...bash("rm -rf ./build"), "ALLOW", "named relative directory"],
  [...bash("rm -rf ~/projects/old"), "ALLOW", "named path under home"],
  // git checkout / restore
  [...bash("git checkout ."), "BLOCK", "checkout ."],
  [...bash("git checkout -- ."), "BLOCK", "checkout -- ."],
  [...bash("git checkout -- ./"), "BLOCK", "checkout -- ./"],
  [...bash("git checkout -- . && npm test"), "BLOCK", "chained"],
  [...bash("git restore ."), "BLOCK", "restore ."],
  [...bash("git restore --worktree ."), "BLOCK", "restore --worktree ."],
  [...bash("git restore --staged --worktree ."), "BLOCK", "staged + worktree"],
  [...bash("git restore --source=HEAD ."), "BLOCK", "restore from source"],
  [...bash("git checkout -- .gitignore"), "ALLOW", "dotfile (was a false positive)"],
  [...bash("git checkout -- src/app.ts"), "ALLOW", "named file"],
  [...bash("git checkout main"), "ALLOW", "switch branch"],
  [...bash("git restore --staged ."), "ALLOW", "only unstages"],
  [...bash("git restore src/app.ts"), "ALLOW", "named file"],
  // git push
  [...bash("git push --force origin main"), "BLOCK", "force push"],
  [...bash("git push -f"), "BLOCK", "short flag"],
  [...bash("git push origin +main"), "BLOCK", "+refspec force"],
  [...bash("git push --force-with-lease origin main"), "ALLOW", "force-with-lease is the safe form"],
  [...bash("git push origin main"), "ALLOW", "ordinary push"],
  // git reset / clean / branch
  [...bash("git reset --hard"), "BLOCK", "hard reset"],
  [...bash("git clean -fd"), "BLOCK", "clean"],
  [...bash("git clean -xdf"), "BLOCK", "clean, flags in another order"],
  [...bash("git clean -n -fd"), "ALLOW", "dry run"],
  [...bash("git clean -nd"), "ALLOW", "dry run, combined"],
  [...bash("git clean --dry-run -fd"), "ALLOW", "dry run, long flag"],
  [...bash("git branch -D main"), "BLOCK", "delete main"],
  [...bash("git branch -D master"), "BLOCK", "delete master"],
  [...bash("git branch -D maintenance"), "ALLOW", "name only starts with main"],
  [...bash("git branch -D feature/x"), "ALLOW", "feature branch"],
  // find
  [...bash("find . -delete"), "BLOCK", "unfiltered, cwd"],
  [...bash("find / -delete"), "BLOCK", "unfiltered, root"],
  [...bash("find ~ -delete"), "BLOCK", "unfiltered, home"],
  [...bash('find . -name "*.pyc" -delete'), "ALLOW", "filtered find is normal usage"],
  // PowerShell
  [...bash("Remove-Item -Recurse -Force C:\\"), "BLOCK", "drive root"],
  [...bash("Remove-Item C:\\ -Recurse -Force"), "BLOCK", "path first"],
  [...bash("Remove-Item -Force -Recurse *"), "BLOCK", "flags swapped, wildcard"],
  [...bash("Remove-Item -Recurse -Force ~"), "BLOCK", "home"],
  [...bash("Remove-Item -Recurse -Force .\\dist"), "ALLOW", "named directory"],
  [...bash("Remove-Item -Recurse -Force C:\\temp\\build"), "ALLOW", "named deep path"],
  // database, fork bomb, ordinary
  [...bash('psql -c "DROP DATABASE prod"'), "BLOCK", "drop database"],
  [...bash("TRUNCATE TABLE users"), "BLOCK", "truncate"],
  [...bash(":(){ :|:& };:"), "BLOCK", "fork bomb"],
  [...bash("npm run build"), "ALLOW", "ordinary command"],

  // no-secrets
  [...code(`const key = "${ANTHROPIC}";`), "BLOCK", "Anthropic key"],
  [...code(`const exampleClient = new Anthropic({ apiKey: "${ANTHROPIC}" });`), "BLOCK", "real key next to the word 'example'"],
  [...code(`const key = "${PLACEHOLDER}";`), "ALLOW", "REPLACE-ME placeholder"],
  [...code(`OPENAI_API_KEY=${OPENAI}`), "BLOCK", "OpenAI project key with _ and -"],
  [...code(`const key = "${STRIPE_PUBLISHABLE}";`), "ALLOW", "Stripe publishable key is public"],
  [...code(`const anon = "${jwt("anon")}";`), "ALLOW", "Supabase anon JWT is public"],
  [...code(`const svc = "${jwt("service_role")}";`), "BLOCK", "Supabase service_role JWT"],
  [...code(`const id = "${AWS}";`), "BLOCK", "AWS access key ID"],
  [...write("/proj/deploy/key.pem", PRIVATE_KEY), "BLOCK", "private key header"],
  [...write("/proj/.env.local", "FOO=bar\n"), "BLOCK", "real env file"],
  [...write("/proj/.env.example", "ANTHROPIC_API_KEY=\n"), "ALLOW", ".env.example with empty values"],
  [...code("export const add = (a: number, b: number) => a + b;"), "ALLOW", "plain code"],
];

let failed = 0;
let count = 0;
const report = (ok, got, label, note) => {
  count += 1;
  if (!ok) failed += 1;
  console.log(ok ? "  ok " : " FAIL", got.padEnd(6), "|", label.padEnd(44), "|", note);
};

for (const [name, payload, want, note] of cases) {
  const got = run(name, payload).status === 2 ? "BLOCK" : "ALLOW";
  const label = payload.tool_input.command ?? `${payload.tool_input.file_path} (${name})`;
  report(got === want, got, label.slice(0, 44), note);
}

// notify-done: the bell has to travel as JSON, because Claude Code captures
// stdout/stderr rather than passing them to the terminal.
const notify = run("notify-done", { hook_event_name: "Stop" });
let parsed = {};
try {
  parsed = JSON.parse(notify.stdout);
} catch {}
report(
  notify.status === 0 && parsed.terminalSequence === "\u0007" && typeof parsed.systemMessage === "string",
  "JSON",
  "notify-done",
  "stdout is JSON with terminalSequence",
);


// --- install.mjs -------------------------------------------------------------
const check = (label, ok, note) => report(ok, "INST", label, note);
const install = (...args) =>
  spawnSync(process.execPath, [path.join(root, "install.mjs"), ...args], { encoding: "utf8" });
const temps = [];
const temp = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sixblocks-kit-"));
  temps.push(dir);
  return dir;
};
const HOOKS = ["block-dangerous", "no-secrets", "format-on-edit", "typecheck-on-edit", "notify-done"];

try {
  // A project that already has settings: unrelated permissions and an unrelated hook.
  const project = temp();
  const settingsFile = path.join(project, ".claude", "settings.json");
  const seed = {
    permissions: { allow: ["Bash(npm test)"], deny: ["Read(./.env)"] },
    hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] }] },
  };
  const seedText = JSON.stringify(seed, null, 4);
  fs.mkdirSync(path.dirname(settingsFile));
  fs.writeFileSync(settingsFile, seedText);

  const first = install(project);
  const afterFirst = fs.readFileSync(settingsFile, "utf8");
  const second = install(project);
  const merged = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
  const hooksText = JSON.stringify(merged.hooks);
  const backups = fs.readdirSync(path.dirname(settingsFile)).filter((f) => f.startsWith("settings.json.bak-"));

  check("install, existing settings", first.status === 0 && second.status === 0, "exit 0, twice");
  check("hook scripts copied", ["_input", ...HOOKS].every((n) => fs.existsSync(path.join(project, ".claude", "hooks", `${n}.mjs`))), "6 files in .claude/hooks");
  check("agent, command, skills copied", ["agents/site-reviewer.md", "commands/ship-phase.md", "skills/cc-fact-check/SKILL.md"].every((f) => fs.existsSync(path.join(project, ".claude", f))), "under .claude/");
  check("unrelated settings survive", JSON.stringify(merged.permissions) === JSON.stringify(seed.permissions) && JSON.stringify(merged.hooks.PreToolUse[0]) === JSON.stringify(seed.hooks.PreToolUse[0]), "permissions and the other hook");
  check("each hook present exactly once", HOOKS.every((n) => hooksText.split(`${n}.mjs`).length === 2), "after two runs");
  check("second run changes nothing", fs.readFileSync(settingsFile, "utf8") === afterFirst && backups.length === 1, "settings identical, one backup");
  check("backup equals the original", backups.length === 1 && fs.readFileSync(path.join(path.dirname(settingsFile), backups[0]), "utf8") === seedText, "byte for byte");

  // Dry run on a fresh directory writes nothing.
  const fresh = temp();
  const dry = install(fresh, "--dry-run");
  check("--dry-run writes nothing", dry.status === 0 && fs.readdirSync(fresh).length === 0 && dry.stdout.includes("settings.json"), "directory still empty, plan printed");

  // A real run with no settings file creates one without the _comment.
  const created = install(fresh);
  const createdSettings = JSON.parse(fs.readFileSync(path.join(fresh, ".claude", "settings.json"), "utf8"));
  check("creates settings when none exists", created.status === 0 && !("_comment" in createdSettings) && HOOKS.every((n) => JSON.stringify(createdSettings.hooks).includes(n)), "hooks only, no _comment");

  // Existing files are never overwritten.
  const edited = path.join(fresh, ".claude", "hooks", "notify-done.mjs");
  fs.writeFileSync(edited, "// mine\n");
  const again = install(fresh);
  check("existing file not overwritten", again.status === 0 && fs.readFileSync(edited, "utf8") === "// mine\n" && again.stdout.includes("skip"), "edited hook kept, listed as skipped");

  // Invalid JSON: stop, change nothing.
  const broken = temp();
  const brokenFile = path.join(broken, ".claude", "settings.json");
  fs.mkdirSync(path.dirname(brokenFile));
  fs.writeFileSync(brokenFile, "{ not json");
  const bad = install(broken);
  check("invalid settings.json", bad.status !== 0 && fs.readFileSync(brokenFile, "utf8") === "{ not json" && fs.readdirSync(path.dirname(brokenFile)).length === 1, "non-zero exit, nothing written");

  // Bad usage.
  check("bad usage", install().status !== 0 && install(path.join(project, "nope")).status !== 0, "no args, missing dir: non-zero");
} finally {
  for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
}

// --- plugin manifests --------------------------------------------------------
const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  } catch {
    return null;
  }
};
for (const file of ["hooks/hooks.json", ".claude-plugin/plugin.json", ".claude-plugin/marketplace.json"]) {
  report(readJson(file) !== null, "JSON", file, "parses");
}

const scripts = Object.values(readJson("hooks/hooks.json")?.hooks ?? {})
  .flat()
  .flatMap((group) => group.hooks.flatMap((h) => h.args ?? []));
report(
  scripts.length === HOOKS.length && scripts.every((a) => fs.existsSync(a.replace("${CLAUDE_PLUGIN_ROOT}", root))),
  "JSON",
  "hooks/hooks.json scripts",
  "every referenced script exists",
);

console.log(failed === 0 ? `\nALL ${count} CASES PASS` : `\n${failed} of ${count} FAILED`);
process.exit(failed ? 1 : 0);
