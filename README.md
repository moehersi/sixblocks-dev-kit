![Terminal card: Claude Code ran git reset --hard, a block-dangerous hook blocked it, and the edits were kept. Headline: Guardrails for Claude Code. 5 hooks, 1 review agent, 1 ship gate, 3 skills. MIT, free.](assets/hero.png)

# sixblocks-dev-kit

[![test](https://github.com/moehersi/sixblocks-dev-kit/actions/workflows/test.yml/badge.svg)](https://github.com/moehersi/sixblocks-dev-kit/actions/workflows/test.yml)

A small, opinionated Claude Code kit: one agent, three skills, one command, and
five hooks (plus the helper they share). Free and MIT licensed. Install it as a
plugin, with one script, or by asking your agent.

![Animated terminal: git reset --hard is typed, the block-dangerous hook refuses it with a reason and a safer alternative, Claude reports that nothing changed, then the no-secrets hook refuses to write a real API key.](assets/demo.gif)

*Replays real output from a Claude Code session with the plugin loaded.*

These are not demo files. They are the actual tooling that shipped
[The Six Blocks](https://sixblocks.vercel.app) — **197 lessons, 412 static
pages, 78 commits, in 22 days** (2026-08-15 to 2026-09-06) — generalized so
they work in your project instead of only in that one.

This is deliberately small. If you want a large catalog, go to
[wshobson/agents](https://github.com/wshobson/agents) or
[anthropics/skills](https://github.com/anthropics/skills) — both excellent and
far bigger than this. What this kit offers instead is a short list of files
that were used hard on a real project, with the reasoning left in the
comments.

## ⚠️ Read before you install

Everything in `hooks/` runs **automatically** on matching tool calls —
no per-run confirmation. Read a hook's source before adding it to a project
you care about. That applies to this repo exactly as much as to any other.

## Install

Pick one. All three install the same files.

### 1. Claude Code plugin

```
/plugin marketplace add moehersi/sixblocks-dev-kit
/plugin install sixblocks-dev-kit@sixblocks
```

The hooks load from the plugin, so nothing is copied into your project. Start a
new session afterwards.

### 2. `install.mjs`

```
node install.mjs /path/to/your-project --dry-run   # print the plan, write nothing
node install.mjs /path/to/your-project
```

It copies the hooks, agent, command and skills into the project's `.claude/`
and merges the hooks into `.claude/settings.json`. It never overwrites a file:
one that already exists is skipped and listed, because you may have edited it.
If a settings file exists it is copied to `settings.json.bak-<timestamp>`
first, and the copy is checked before anything is written. Your permissions and
other hooks are left alone, and a hook that is already there is not added
again, so running it twice changes nothing. If the settings file is not valid
JSON it stops without writing. Needs Node 18+.

The paths it writes go through `${CLAUDE_PROJECT_DIR}`, so they still resolve
after Claude `cd`s into a subfolder. One entry looks like this:

```json
{
  "matcher": "Bash",
  "hooks": [
    { "type": "command", "command": "node", "args": ["${CLAUDE_PROJECT_DIR}/.claude/hooks/block-dangerous.mjs"], "timeout": 10 }
  ]
}
```

### 3. Ask your agent

The `SKILL.md` at the repo root is an installer skill. It tells the agent to
show you each hook and get a yes before installing, then uses route 1 or 2. Add
it with `npx skills add moehersi/sixblocks-dev-kit`, or clone this repo and say
"install sixblocks-dev-kit in this project".

### Try it for one session first

From a clone or an unzipped download, load the kit without installing it:

```
claude --plugin-dir /path/to/sixblocks-dev-kit
```

Nothing is copied; the hooks are gone when the session ends.

## What's in it

### Agent

| File | Does |
|---|---|
| `agents/site-reviewer.md` | Reviews web app code for correctness, accessibility, type safety, performance, and design-system violations. Edit the verify-command list and the design-token rules to match your project. |

### Skills

| File | Does |
|---|---|
| `skills/beginner-voice/SKILL.md` | Writing guidance for prose a non-expert reads — docs, UI copy, error messages. Second person, one idea per sentence, define terms at first use. |
| `skills/cc-fact-check/SKILL.md` | Verification process for any Claude Code command, flag, or behaviour claim before it ships in your docs. "Memory is not a source." |
| `skills/screenshot-capture/SKILL.md` | Standards for consistent terminal and browser screenshots, so a hundred images look like one person took them. |

### Command

| File | Does |
|---|---|
| `commands/ship-phase.md` | A verify-then-commit gate: run the checks, only commit if everything is green, never describe a failing check as "mostly working." Edit the check list for your project. |

### Hooks

| File | Event | Does | Prerequisite |
|---|---|---|---|
| `hooks/_input.mjs` | (shared helper) | Every hook below imports this. **Required.** | — |
| `hooks/block-dangerous.mjs` | PreToolUse (Bash) | Blocks a narrow set of irreversible commands. A safety net against accidents, not a security boundary. | none |
| `hooks/no-secrets.mjs` | PreToolUse (Edit\|Write) | Refuses to write a real-looking API key, token, service-role JWT, or private key to disk. Placeholders and public keys (Stripe `pk_live_`, Supabase anon) pass. Only sees Edit/Write content — see Known limitations. | none |
| `hooks/format-on-edit.mjs` | PostToolUse (Edit\|Write) | Runs Prettier on any file just written. | **Prettier installed locally** — otherwise it silently no-ops (fails open by design). |
| `hooks/typecheck-on-edit.mjs` | PostToolUse (Edit\|Write, `.ts`/`.tsx`) | Runs project-wide `tsc --noEmit` after a TypeScript edit and reports only the errors in the file just edited, so errors elsewhere in the project do not nag after every edit. | **TypeScript installed locally** + a working `tsconfig.json` — same silent no-op otherwise. |
| `hooks/notify-done.mjs` | Stop | Terminal bell and one line when a long run finishes, sent as hook JSON (`terminalSequence`) because Claude Code captures raw stdout/stderr. Set `LABEL` to your project name. Checked against the hooks docs but not yet confirmed in a live session — try it once. Built-in alternative with no hook: `"preferredNotifChannel": "terminal_bell"` in your settings. | none |

## block-dangerous: what it actually blocks

Run `node test-hooks.mjs` to check it yourself. It spawns the real hook scripts
with the JSON Claude Code would send and checks the exit code (2 = block), so
what passes is what runs. It covers `block-dangerous` (62 cases),
`no-secrets` (12), `notify-done` (1), `install.mjs` (12, in throwaway temp
directories) and the plugin manifests (4). Current result, excerpt:

```
  ok  BLOCK  | rm -rf ~/*                                   | everything under home
  ok  ALLOW  | rm -f /tmp/scratch.txt                       | named absolute file (was a false positive)
  ok  ALLOW  | rm -rf ~/projects/old                        | named path under home
  ok  BLOCK  | git checkout -- . && npm test                | chained
  ok  ALLOW  | git checkout -- .gitignore                   | dotfile (was a false positive)
  ok  ALLOW  | git restore --staged .                       | only unstages
  ok  BLOCK  | git push origin +main                        | +refspec force
  ok  ALLOW  | git clean --dry-run -fd                      | dry run, long flag
  ok  ALLOW  | find . -name "*.pyc" -delete                 | filtered find is normal usage
  ok  BLOCK  | Remove-Item -Force -Recurse *                | flags swapped, wildcard
  ok  BLOCK  | /proj/src/app.ts (no-secrets)                | real key next to the word 'example'
  ok  ALLOW  | /proj/src/app.ts (no-secrets)                | Supabase anon JWT is public
  ok  JSON   | notify-done                                  | stdout is JSON with terminalSequence
  ok  INST   | second run changes nothing                   | settings identical, one backup
  ok  INST   | backup equals the original                   | byte for byte
  ok  INST   | invalid settings.json                        | non-zero exit, nothing written
  ok  JSON   | hooks/hooks.json scripts                     | every referenced script exists

ALL 91 CASES PASS
```

The two "was a false positive" rows are why the table exists: an earlier
version anchored its patterns loosely and blocked `rm -f /tmp/anything`
(any absolute path) and `git checkout -- .gitignore` (any dotfile). A safety
net that fires on ordinary commands gets switched off, and then it protects
nothing.

## Known limitations

**`block-dangerous.mjs` matches its patterns anywhere in the command text,
including inside quoted strings.** A command that merely *mentions* a
dangerous pattern — a test fixture, an echo, a grep — gets blocked. This
happened three times while writing this repo. Fixing it properly needs real
shell parsing; a half-parser would be worse than the honest limitation, so it
is documented rather than papered over. It is consistent with what the hook
says about itself: a safety net for accidents, not a security boundary.

**`no-secrets.mjs` only sees what Edit and Write put on disk.** A key written
through Bash (`echo KEY > file`) is not caught. It also judges the matched key
itself, not the text around it, so a placeholder has to look like one
(`REPLACE`, `example`, `xxxx`, ...).

**The `format-on-edit` and `typecheck-on-edit` hooks fail open.** If the tool
is not installed they do nothing, quietly — the reason goes to stderr, which
only shows in debug output (`claude --debug`). That is intentional — a hook that
breaks the session because a dependency is missing is worse than one that
skips — but it means "installed and working" is not something you can assume.
Check it once.

## What is deliberately not here

The course this came from also has agents that draft lessons, audit curriculum
coverage, simulate a beginner reading a draft, and lint MDX structure. They are
not here because they are **useless outside that repo** — they encode one
project's content template and folder layout — not because they are secret.
Shipping them would make this kit bigger and worse.

The same logic is why the kit itself is 12 files instead of 200. The rest of
the repo is the README, license, changelog, installer, tests, and packaging.

## License

MIT — see `LICENSE`. Copy it, change it, ship it in your own project. No
attribution required.

---

Built while making [The Six Blocks](https://sixblocks.vercel.app), a free
course that takes someone who has never opened a terminal to a deployed,
paid product. The [full inventory](https://sixblocks.vercel.app/resources) of
every agent, skill, hook, and command used to build that site — including the
ones held back above — is public there.
