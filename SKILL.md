---
name: sixblocks-dev-kit
description: Installs the sixblocks-dev-kit into a project for Claude Code - five guardrail hooks (block irreversible shell commands, refuse to write real API keys, run Prettier and tsc after edits, notify when a run ends), a UI review agent, a verify-then-commit command, and three writing and verification skills. Use when the user says "install sixblocks-dev-kit", "add safety hooks to Claude Code", "block rm -rf and force pushes", or "stop Claude from committing secrets", or asks for a verify-then-commit gate. Walks the user through reading each hook before anything is installed.
license: MIT
---

# sixblocks-dev-kit installer

A small kit extracted from a real project (https://github.com/moehersi/sixblocks-dev-kit). This skill installs it with the user, not for them: the hooks run automatically on every matching tool call, so the user has to see what they are agreeing to.

Requires Node 18+. No other dependencies.

## What is in the kit

| Part | Files | Does |
|---|---|---|
| Hooks | `hooks/*.mjs` | `block-dangerous` (Bash), `no-secrets` (Edit/Write), `format-on-edit` (Prettier), `typecheck-on-edit` (tsc, `.ts`/`.tsx`), `notify-done` (Stop). `_input.mjs` is the helper they share. |
| Agent | `agents/site-reviewer.md` | Reviews web app code for correctness, accessibility, types, performance. |
| Command | `commands/ship-phase.md` | Runs the checks, commits only if all are green. |
| Skills | `skills/beginner-voice`, `cc-fact-check`, `screenshot-capture` | Writing for beginners, verifying Claude Code claims, consistent screenshots. |

## Install

Follow these steps with the user, in order.

1. **Say what will happen.** List the five hooks and the other parts. Say plainly that hooks run automatically on every matching tool call, with no confirmation each time.
2. **Show each hook.** Print the source of every file in `hooks/` and get an explicit yes before installing. If they decline one, tell them to delete that block from the settings after install (or skip the hook route).
3. **Pick a route.**
   - If they use Claude Code, prefer the plugin. Tell them to run these two commands themselves:
     `/plugin marketplace add moehersi/sixblocks-dev-kit`
     `/plugin install sixblocks-dev-kit@sixblocks`
   - Otherwise run `node install.mjs <project-dir> --dry-run` from this kit's directory, show the plan, get a yes, then run it again without `--dry-run`.
   - If the kit's files are not on disk (a marketplace may deliver only this file), get them first with `git clone https://github.com/moehersi/sixblocks-dev-kit` into a folder outside the user's project, and run `install.mjs` from there.
4. **Never edit `.claude/settings.json` by hand to install.** `install.mjs` merges into it, writes a `settings.json.bak-<timestamp>` first, never overwrites an existing file, and skips hooks that are already there. If the settings file is not valid JSON it stops and writes nothing.
5. **Check it.** Run `node test-hooks.mjs` in the kit directory and paste the real last lines of the output, including the `ALL n CASES PASS` line. If anything fails, say so; do not summarize it as working.
6. **Tell the user** to restart Claude Code or start a new session so the hooks load. `format-on-edit` needs Prettier and `typecheck-on-edit` needs TypeScript (with a `tsconfig.json`) installed in the project. Without them those two do nothing, silently.

## Uninstall

- Plugin: `/plugin uninstall sixblocks-dev-kit@sixblocks`.
- Manual: delete the copied files from `.claude/` and remove the matching hook entries from `.claude/settings.json`, or restore the `settings.json.bak-<timestamp>` file.

## Known limits

- `block-dangerous` is a safety net against accidents, not a security boundary.
- It matches its patterns anywhere in the command text, so a quoted string that merely mentions `rm -rf /` is blocked too.
- `no-secrets` only sees what Edit and Write put on disk. A key written through Bash (`echo KEY > file`) is not caught.
- `format-on-edit` and `typecheck-on-edit` fail open: a missing tool means they quietly do nothing.
