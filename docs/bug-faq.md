# Bug FAQ

## Where are the shared Claude skill settings, and why was the standard project path missing?

**Symptom.** At revision `85fcd55` the project settings file was missing from its expected location even though the repository contained the intended `skillOverrides`. This entry concerns the skill-mono checkout.

**Confirm.** From the repository root run `git ls-tree -r --name-only 85fcd55 -- .claude/settings.json settings/claude.json`. It lists only the second path. Claude Code discovers shared project settings at [the standard project path](https://code.claude.com/docs/en/settings#share-settings-with-your-team).

**Cause and fix.** The overrides were published as a manual template. The canonical file now lives at [`.claude/settings.json`](../.claude/settings.json), and the old template path links to it. Open a new Claude Code session in this checkout. For other projects, follow the [installation instructions](../README.md#on-demand-invocation).

**Prevention.** Confirm the canonical path is tracked, parse it with `python3 -m json.tool .claude/settings.json`, and run `cmp .claude/settings.json settings/claude.json` to check compatibility. These checks cover the repository layout and JSON contents. Effective settings in a particular session also depend on its configuration sources.

## How can a reviewer pass a candidate whose required check failed?

At `da63738`, a matching reviewed tree and `VERDICT: PASS` allowed `paseo.publish-pr` to proceed with either a failed current receipt or a passing receipt from an older tree. The publisher checked the review identity but never read the project check results.

Run the [acceptance check](../automation/coffee-bean/skills/intake-task/references/review-to-pr.md#verify-required-checks) before commit or push. Correct a confirmed failure and rerun stale checks on the frozen candidate. The [publication tests](../automation/coffee-bean/test/open-reviewed-pr.test.mjs) exercise both cases with a passing reviewer and a mock GitHub transport.

## Why does review-context fail on Bun when a snapshot includes an untracked file?

On Bun 1.4.4 at revision `9031dde`, the first case in `bun test ./tests/review-context.test.mjs` fails with `entry.isDirectory is not a function`. Reading raw filename bytes together with `withFileTypes` returned entries without directory methods. The [archive reader](../skills/run-paseo-workflow/scripts/review-context.mjs) now reads the raw names, checks UTF-8, and uses `lstatSync` to identify each file type. Run the [snapshot regression suite](../tests/review-context.test.mjs) under both Bun and Node.
