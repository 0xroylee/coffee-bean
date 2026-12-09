---
name: pr-review-with-screenshots
description: Run the legacy screenshot review only when explicitly requested by name.
disable-model-invocation: true
---

# Review visible behavior

Identify the artifact (shipped UI, gallery or prototype), changed user action and expected result. Judge a mock against what it claims to implement. Read the relevant acceptance criteria, decisions, project design rules and capture instructions. Treat the implementer's report as claims.

## Bind the evidence

With `run-paseo-workflow`, use its frozen candidate, permissions, reviewer route and verdict contract. Standalone, stop writers and record the repo, workspace, branch, base, HEAD and a content identity covering staged, unstaged and untracked files. Check identity at review start and before verdict. If it changes, stop and request a new freeze.

Verify the running build matches the candidate. Use the verified PR head when it represents the whole change. A known PR that cannot be verified blocks that gate. Otherwise label the review local. Preserve user edits. Work read-only: no repository writes, publishing, live-system calls, child agents, full test suite or daemon restart.

## Choose the captures

Start with the affected action and the viewport or state most likely to fail. Add a capture for a distinct risk or a required project check. For shared components, inspect affected neighboring screens. Cover relevant breakpoint boundaries, compact/wide layouts, themes and states such as loading, overlays and keyboard focus. Record tested, unverified or unaffected for each supported target. Distinguish browser viewports, drawn device frames and actual native pixels.

For regressions, match baseline and candidate route, data, viewport, theme, scroll, fonts and motion state. Use an existing baseline or an authorized separate copy. Record intentional differences and missing baselines. For new screens, compare against acceptance criteria.

Inspect the running app’s screenshots for the selected states. With the capture tool, use its pass summary to select images. Keep full originals and label crops. For clipping, wrapping, contrast or target-size defects, pair the screenshot with a measurement and the design rule. Verify the fixture can produce the reported state. Exercise the action when reachability, focus or motion matters. Use the project's required before/after measurements for performance claims.

Only for the Paseo application itself, consult `docs/qa.md`, `docs/design.md`, `docs/browser-capture-harness.md` and the theme tokens in `packages/app/src/styles/theme.ts`. Guest compositor and keyboard boundaries require real Electron evidence. Use the capture harness in an authorized external copy, preserving parking geometry and focus behavior.

## Capture with the tool

For a web UI with Playwright in the target project, use the [manifest and capture command](references/capture-tool.md). Follow the summary on each pass and keep the tool’s filenames and results. For manual captures use the naming below.

## Report

Save allowed captures outside tracked source in the assigned directory, or `/tmp/pr-review-with-screenshots/<candidate-id>/<attempt>/` for standalone review. Use `<before|after>-<platform>-<route>-<state>-<theme>-<width>x<height>.png`. Record logical viewport and device pixel ratio. If capture or server startup exceeds permissions, use coordinator-supplied artifacts or record the gap.

For each finding give severity, expected and observed behavior, impact, candidate `file:line`, and the screenshot inline by absolute path. Include build provenance, reproduction steps, command results and paths to raw evidence. State what would close each evidence gap.

Return one verdict. Standalone: `APPROVE` requires stable identity, complete required evidence and no blocker. Otherwise use `CHANGES REQUESTED`. Under Paseo, identity mismatch takes precedence (`INSUFFICIENT_EVIDENCE`). On a verified candidate use `NEEDS_CHANGES` for a confirmed blocker, `INSUFFICIENT_EVIDENCE` for a required evidence gap alone, and `PASS` when required checks succeed.
