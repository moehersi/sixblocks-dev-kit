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
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const hook = (name) =>
  fileURLToPath(new URL(`./.claude/hooks/${name}.mjs`, import.meta.url));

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
const report = (ok, got, label, note) => {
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

const total = cases.length + 1;
console.log(failed === 0 ? `\nALL ${total} CASES PASS` : `\n${failed} of ${total} FAILED`);
process.exit(failed ? 1 : 0);
