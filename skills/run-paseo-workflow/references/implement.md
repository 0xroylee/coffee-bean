# Implement

Read this when writing an implementer assignment.

## Implementer assignment

Give the implementer: the objective, the accepted plan text (including its `## Module design` section or N/A line) or the bounded unit, the exact workspace and baseline (commit hash or equivalent frozen revision), ownership (the files it may change and nothing else), acceptance criteria, authorized checks, the report contract. Use the authorized checks. Include the regression tests below for defect corrections. For other work, keep the project’s existing tests unless the brief or project calls for more. The implementer builds the interfaces the Module design names; a needed interface outside it goes in the report as a design question.

Copy `safety-boundaries.md` §3 into the assignment's Rules section. Add the unit's own list of files that the implementer must not touch (sibling units' files, checker files that another unit owns).

Codex implementers run in a workspace-write sandbox: no network, no local ports, no git writes, no writes outside the worktree. Therefore:

- the report is delivered in the final message between `=====BEGIN IMPL REPORT <token>=====` / `=====END IMPL REPORT <token>=====` with a last line `STATUS: SUCCESS <token>` or `STATUS: FAILURE <token>`; extract it from the rollout (tolerate a truncated end marker);
- send checks that require permissions the worker lacks to the coordinator, using the project commands authorized at kickoff; continue the remaining checks and report the gap;
- the coordinator commits.

For `gpt-6.1-terra`, send one ordered step per message, each with its own check, from the first assignment. Given a whole multi-file unit in one message, it often ends after reading with a FAILURE report and no edits. Treat such a report with no blocker as an early stop and resend that step to the same worker.

## Correction assignment

For a reported bug, check the target repo's troubleshooting guide for a matching trigger. When a confirmed incident has a reusable diagnosis, include its FAQ entry in the unit's ownership before freeze and use `bug-faq` to record the evidence, fix and prevention check. Review-only assignments report findings without editing the FAQ.

Use the initial development route, reasoning effort and speed. Assign only the confirmed blockers selected under `review.md`. For each, give the violated requirement, expected and observed behavior, evidence, owned files and acceptance check. Link the full review as context. A should-fix or note stays advisory unless the user adopts it as a scope revision.

For every correction, name the rule that failed and trace the inputs and entry points that share the cause. Fix the shared behavior. Add a regression test for the reproduction and at least one other case that would escape a fix limited to that example.

In a disposable copy of the corrected code, deliberately break the rule, for example by handling only the reported input. Run the regression test and verify that the expected behavioral assertion fails. Run the same test on the clean candidate and verify that it passes. Report the mutation, command and both results. If the sandbox cannot host the copy, pass the check to the coordinator. Missing results leave the correction unverified.

## Accepting implementation

Read the report and actual diff. If a build or acceptance check on the corrected candidate confirms that the same rule still fails, go directly to the [failed-unit handoff](review.md#failed-unit-sub-issue-and-replan). For document-heavy candidates, verify changed path and line references, reproduce reported measurements with the stated command when authorized, and compare consequential claims with the source before the first freeze.

## Sync an existing product map

When an implementation changes a mapped outcome, entry point, check or shared relationship, or introduces a user feature, the coordinator assigns one `feature-map-sync` worker before freeze. Give it the accepted feature IDs and intended outcomes, baseline, current worktree and ownership of the map only. Send a reported product regression through the ordinary blocker gate; a map rewrite cannot settle it. Missing required evidence follows the evidence gate. Wait for product writers to finish. Use the selected development route and launch gate in Paseo, with `create-product-feature-map` as the assignment when native worker profiles are unavailable. Charge the worker to the existing implementation budget. Recheck affected rows after corrections and review the map diff alongside the code. For parallel units sharing a map, assign one writer at integration. On review-only requests use read-only mode if map drift is relevant. A repository without a map opts in through a create request.

## Parallel units

Give each unit its own worktree at the same recorded baseline, chosen under [Reuse worktrees](kickoff.md#reuse-worktrees), including relevant uncommitted inputs. Give shared files and integration one owner. Start all ready units before waiting; serialize when isolation or ownership cannot be established. Do not start from a remote default branch merely because it is the tool's default.

## Checkpoints

After each coherent work batch and before handoff or compaction, have the worker report the attempt token, role, workspace/baseline, evidence, diff identity, remaining tasks, decisions, checks and owned running commands. For a Codex worker confined to the worktree, collect the checkpoint from its session and have the coordinator save it outside tracked source. Workers with permission to write the checkpoint path can replace it atomically.
