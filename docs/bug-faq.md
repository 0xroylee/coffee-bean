# Bug FAQ

## Where are the shared Claude skill settings, and why was the standard project path missing?

**Symptom.** At revision `85fcd55` the project settings file was missing from its expected location even though the repository contained the intended `skillOverrides`. This entry concerns the skill-mono checkout.

**Confirm.** From the repository root run `git ls-tree -r --name-only 85fcd55 -- .claude/settings.json settings/claude.json`. It lists only the second path. Claude Code discovers shared project settings at [the standard project path](https://code.claude.com/docs/en/settings#share-settings-with-your-team).

**Cause and fix.** The overrides were published as a manual template. The canonical file now lives at [`.claude/settings.json`](../.claude/settings.json), and the old template path links to it. Open a new Claude Code session in this checkout. For other projects, follow the [installation instructions](../README.md#on-demand-invocation).

**Prevention.** Confirm the canonical path is tracked, parse it with `python3 -m json.tool .claude/settings.json`, and run `cmp .claude/settings.json settings/claude.json` to check compatibility. These checks cover the repository layout and JSON contents. Effective settings in a particular session also depend on its configuration sources.
