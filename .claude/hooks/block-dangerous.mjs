/**
 * block-dangerous — PreToolUse (Bash)
 *
 * Refuses a small set of commands that destroy work irreversibly. This is a
 * safety net, not a security boundary: it stops an accident, not an attacker.
 *
 * Every rule here is narrow on purpose. A hook that blocks too much gets
 * disabled, and then it protects nothing.
 */

import { readHookInput, deny, allow } from "./_input.mjs";

// An argument ends at whitespace, a shell separator, or the end of the command.
// Anchoring on this instead of a bare `$` is what lets
// `git checkout -- . && npm test` be caught while `git checkout -- .gitignore`
// is not.
const END = String.raw`(?=\s|;|&|\||$)`;

const RULES = [
  {
    // rm -rf against a root, a home directory, the current or parent
    // directory, or a bare wildcard.
    //
    // Each target is anchored so it must be the WHOLE argument. Without the
    // anchors, the bare `\/` alternative matched the leading slash of any
    // absolute path, so `rm -f /tmp/scratch.txt` — an explicitly named file —
    // was blocked. A safety net that fires on ordinary commands gets switched
    // off, and then it protects nothing.
    pattern: new RegExp(
      String.raw`\brm\s+(-[a-z-]+\s+)+["']?(([/~]|\$\{?HOME\}?)/?\*?|\.{1,2}/?|\*)["']?${END}`,
      "i",
    ),
    reason:
      "`rm -rf` targeting a root, home directory, current or parent directory, or bare wildcard. Name the exact directory instead.",
  },
  {
    // `--force-with-lease` is the safe form; `+main` is a force push in disguise.
    pattern: new RegExp(
      String.raw`\bgit\s+push\b[^\n;&|]*(\s--force(?!-with-lease)|\s-[a-z]*f[a-z]*${END}|\s\+\S)`,
      "i",
    ),
    reason:
      "Force push. Use `--force-with-lease`, which refuses when someone else has pushed since you last fetched.",
  },
  {
    pattern: /\bgit\s+reset\s+--hard\b/i,
    reason:
      "`git reset --hard` discards uncommitted work with no recovery. Use `git stash` first, or commit to a scratch branch.",
  },
  {
    // A dry run (`-n`, `--dry-run`) deletes nothing, and it is exactly what
    // we want Claude to do first, so it must not be blocked.
    pattern:
      /\bgit\s+clean\b(?![^\n;&|]*(\s-[a-z]*n|--dry-run))[^\n;&|]*\s-[a-z]*[fd]/i,
    reason:
      "`git clean -fd` deletes untracked files permanently. Run it with `-n` first and read the list.",
  },
  {
    // Anchored to a BARE `.`. Unanchored, the `\.` matched the leading dot of
    // every dotfile, so `git checkout -- .gitignore` was blocked despite
    // naming exactly one file. `git restore --staged .` only unstages, so it
    // is left alone; any other flag mix (`--staged --worktree`, `--source=`)
    // still rewrites the working tree.
    pattern: new RegExp(
      String.raw`\bgit\s+(checkout\s+(--\s+)?|restore\s+(?!(--staged|-S)\s+\.)((--?\S+)\s+)*)\./?${END}`,
      "i",
    ),
    reason:
      "`git checkout -- .` / `git restore .` discards every uncommitted change in the tree. Name the specific file.",
  },
  {
    pattern: new RegExp(String.raw`\bgit\s+branch\s+-D\s+(main|master)${END}`, "i"),
    reason: "Deleting the main branch.",
  },
  {
    // Only an unfiltered find is blocked; `find . -name "*.pyc" -delete` is
    // ordinary clean-up.
    pattern: new RegExp(
      String.raw`\bfind\s+([/~]|\$\{?HOME\}?|\.{1,2})/?\s+-delete${END}`,
      "i",
    ),
    reason:
      "`find -delete` with no filter removes everything under the path. Add a filter or name the exact directory.",
  },
  {
    // PowerShell takes its flags in any order, so both are lookaheads and the
    // target is whichever argument is a drive root, `~`, `.`, or a bare
    // wildcard.
    pattern: new RegExp(
      String.raw`\bRemove-Item\b(?=[^\n;&|]*\s-Recurse\b)(?=[^\n;&|]*\s-Force\b)[^\n;&|]*\s["']?(([a-z]:[\\/]?|[\\/]|~[\\/]?|\.{1,2}[\\/]?)\*?|\*)["']?${END}`,
      "i",
    ),
    reason:
      "Recursive forced delete against a root or wildcard path. Name the exact directory.",
  },
  {
    pattern: /\b(drop\s+database|truncate\s+table)\b/i,
    reason: "Destructive database statement.",
  },
  {
    pattern: /:\(\)\s*\{\s*:\|:&\s*\}\s*;\s*:/,
    reason: "Fork bomb.",
  },
];

const input = await readHookInput();
const command = input?.tool_input?.command;
if (typeof command !== "string" || command.length === 0) allow();

for (const rule of RULES) {
  if (rule.pattern.test(command)) {
    deny(
      "PreToolUse",
      `Blocked by the block-dangerous hook.\n\n${rule.reason}\n\nCommand: ${command}\n\nIf this is genuinely what you want, tell the user what will be lost and let them run it themselves.`,
    );
  }
}

allow();
