# Changelog

## 1.1.0 — 2026-12-23

- Free and MIT licensed, as before. The install steps no longer mention Agensi, where the kit was never listed.
- Fix: `node test-hooks.mjs` reported 2 failures when run from a downloaded zip, because the plugin manifests were left out of it. They are now included.
- README: a way to try the kit for one session with `claude --plugin-dir`.

## 1.0.0 — 2026-12-08

Hook hardening (PR #1):

- `block-dangerous` catches `rm -rf ~/ ./ .. $HOME`, `git checkout .`, `git restore .`, `+refspec` force pushes, unfiltered `find -delete`, `Remove-Item` with flags in any order, and chained commands. It no longer blocks `git clean` dry runs.
- `no-secrets` judges a placeholder by the matched key itself, not the text near it. It catches `sk-proj` keys with `_` and `-`, and no longer blocks public keys (Stripe `pk_live_`, Supabase anon).
- `typecheck-on-edit` reports only errors in the edited file and handles CRLF.
- `notify-done` rings the bell through hook JSON (`terminalSequence`), because stdout and stderr are captured.
- `deny()` signals with exit 2 and stderr only. `ship-phase` uses `$ARGUMENTS`.
- `test-hooks.mjs` spawns the real hooks with Claude Code's JSON input instead of testing copied patterns.

Packaging:

- The kit now uses the standard plugin layout at the repo root, so one tree serves all three routes. `.claude/` is gone.
- Claude Code plugin: `.claude-plugin/plugin.json`, `marketplace.json`, and `hooks/hooks.json`.
- Manual install: `node install.mjs <project>` copies files without overwriting and merges the hooks into `.claude/settings.json` after writing a backup.
- Agensi and `npx skills add`: a root `SKILL.md` that walks the agent through the install with the user.
- `test-hooks.mjs` also tests the installer and checks the plugin manifests. CI runs it on Linux and Windows.
