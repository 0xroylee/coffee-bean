# Freeze, independent review, corrections

Read this when a candidate is ready for review.

## Freeze

Stop all writers. Use the target's immutable revision or content manifest as the baseline. For a non-Git tree or exported artifact, preserve complete snapshots, including relevant metadata; verify the current identity at start and end and review the full comparison with the project's own tools. If identity cannot be established, return `INSUFFICIENT_EVIDENCE`.

For Git, record repository, workspace, base commit, and staged, unstaged and untracked changes. Preserve unrelated user edits. Hash the full candidate (HEAD alone omits uncommitted content):

```sh
{ git diff <base> --binary; git ls-files --others --exclude-standard | LC_ALL=C sort | while IFS= read -r f; do printf '%s  %s\n' "$(shasum -a 256 "$f" | cut -d' ' -f1)" "$f"; done; } | shasum -a 256
```

For the Git helper, keep `tracked.diff`, `untracked/`, `status`, `sha256` and the full base commit ID in `base` under `candidates/<unit>-<n>/`. Create an empty `untracked/` if there are no untracked files. Preserve the frozen bytes for comparison with the authorized commit.

## Dispatch one reviewer

Use the verified review route and a fresh worker. Before dispatch, apply the remaining-budget check in `kickoff.md`. For review-only requests, freeze the named tree or PR, omit build artifacts that do not exist, and finish with the verdict.

Give the worker a brief with six sections:

1. **Candidate.** Workspace, baseline and current revision, status, frozen identity and command to recompute it at start and end. Any mismatch yields `INSUFFICIENT_EVIDENCE`.
2. **Inputs.** State the goal, ownership, acceptance criteria and applicable repo rules. Link the unit assignment, plan, decisions, implementer's claims and coordinator checks by path. Supply a result and evidence location per check. Include verified accepted limits from the existing PR body or the requester's recorded words. Record the approval evidence for each limit. If there are none, write `None.` Open full logs or history to resolve a specific claim.
3. **Severity.** A blocker must violate an acceptance criterion, supported behavior, or explicit repo or ownership rule. Give expected versus observed and the smallest decisive evidence: a failing check, matched capture, or direct source proof. An expected refusal passes its case when the agreed response and effects match. A request to change that product decision goes back to intake. Group findings with the same cause. A defect that occurs only in a failure outside the unit's failure model, or only in unchanged shared code the unit reuses, is advisory: name it with its location so it can become a follow-up. Other improvements are advisory.
4. **Scope.** Read the accepted limits in the review brief as scope. List a matching finding as accepted, not as a blocker, and keep it visible in the report. On first review inspect the full unit diff and verify its acceptance criteria. Trace affected callers and relevant failure modes. If safety hinges on an unresolved assumption about a downstream consumer, use pstack’s [blast-radius](https://github.com/cursor/plugins/blob/eb55343ae3a4756eb49fee9367d1e870992414b4/pstack/skills/blast-radius/SKILL.md) for that assumption with the same reviewer, frozen evidence and authorized checks. For an interface change, use `codebase-design` to check interfaces, depth, seams and adapters against the plan. If the plan says module design is N/A, check that assumption. Apply the same blocker rule to design findings.
5. **Permissions.** Copy `safety-boundaries.md` §4 and list authorized commands. For visible UI use the same reviewer and `pr-review-with-screenshots`. Name required skills and their paths on the reviewer's host (`~/.codex/skills/<name>/SKILL.md` or the Claude equivalent). Record a missing skill as a limit.
6. **Result.** Give the checkpoint and report paths. Record attempt token, start/end identities, findings by severity with `path:line`, commands, outcomes and limits. End with one verdict.

### Visible UI captures

Before the first freeze, the coordinator can run one capture pass on the built candidate and send the defects it finds to the implementer. Review counting starts at the first independent review. After that pass, captures run in parallel with review, so review does not wait for them:

- Freeze and dispatch the reviewer as soon as the coordinator's checks pass.
- After a correction, recapture only the screens and states that the correction changed. Give these captures to the reviewer as evidence. A defect that a capture finds goes to the review as a finding, not to an extra fix round.
- Keep one capture stack for the unit. A dev server that watches the worktree rewrites ignored generated output. Stop the server and remove that output before the coordinator runs its checks.
- Start a fresh capture worker for each pass. Give it the stack, the script paths and the previous capture report by path. A worker that carries every earlier pass re-reads all earlier screenshots on each turn.
- The first pass saves its seed and capture scripts as files in the run directory. Later passes run those files again and change only the screens or states that the pass needs.
- Wait for a capture run with one command that blocks until the run ends, with a timeout. A polling loop with short sleeps adds a model turn for each check.
- For a web UI with Playwright in the project, use the [capture tool](../../pr-review-with-screenshots/SKILL.md#capture-with-the-tool). The manifest is the pass's capture file. The worker reads `summary.md` and opens only the PNGs it lists.

### Reviewing a correction

Generate a short packet before dispatch (Node.js and Git). Run the [helper](../scripts/review-context.mjs) from the installed skill, using a fresh output directory outside the reviewed checkout:

```sh
node "$skill_dir/scripts/review-context.mjs" "$prev" "$current" \
  --repo "$worktree" --current-id "$recorded_identity" --report "$prior_report" --blocker "$open_finding" \
  --evidence "$current_receipt" --out "$run_dir/candidates/$attempt-delta"
```

Repeat `--blocker` and `--evidence` as needed. For legacy freezes without `base`, supply `--previous-base` and `--current-base` independently from their recorded assignments. Match both IDs to the run record and the report to the previous verdict. The packet lists up to 30 changed paths and links the full path list and binary-capable diff.

Choose relevant public names from the change or accepted plan. Pass each as `--ref LITERAL` (for example a route, field, config key, CLI option or document anchor; use `--ref=--dry-run` for a flag). The helper searches the frozen tree’s text files across file types, excluding `.env*`. Requested terms take priority over changed paths in its 12-search budget. Each hit shows up to six paths, unchanged files first. Missing, dynamic, generated or external consumers need independent tracing. For CSS changes, the existing selector-to-template hints are additional evidence leads.

Use the target project's supported entry points, required checks and evidence for the verdict. Node and Git run on the coordinator host; the target project can use any language. If the helper is unavailable, use the full frozen diff and evidence directly. Preserve the live start/end identity checks.

On a nonzero exit, mismatched receipt, or unverified archive scope or file metadata, use the full review path. The helper compares regular-file untracked archives; their legacy digest does not prove permissions or symlink targets. The packet never supplies a verdict.

For a verified packet, send the open blockers, correction diff and current check results. Link the full frozen diff and prior report for on-demand access. For historical criteria, identify the relevant file at the recorded baseline (`git show <base>:<path>`) or link a readable excerpt labeled with its revision and path.

Include the violated rule and the [regression test results](implement.md#correction-assignment) for each correction. Check that the intentional fault failed the expected assertion and the same test passed on the candidate.

Include these instructions in the reviewer's **Scope** section.

> Recheck each blocker on the current candidate. Inspect affected callers first, including unchanged consumers. If acceptance explicitly depends on documented baseline behavior, read the relevant baseline evidence and current callers together in the first batch. Open the full diff or prior report only for a specific acceptance question the correction and current evidence leave unresolved.

The verdict covers the whole current unit. Cite prior verified evidence only where inputs, behavior and relevant dependencies still match. Run required current-candidate checks. If the prior freeze or evidence cannot be matched, or the effects cannot be bounded, review the full diff. On a worker replacement use the full coverage required by `recovery.md`.

## Decide and act

| On the frozen candidate | Verdict and action |
| --- | --- |
| Identity mismatch | `INSUFFICIENT_EVIDENCE`. Hold publication and reconcile the frozen identity under the limits below. |
| Confirmed blocker | `NEEDS_CHANGES`. On implementation runs, use the correction or replan decision below. |
| Required evidence missing, no confirmed blocker | `INSUFFICIENT_EVIDENCE`. Hold publication and collect the evidence. |
| Required checks pass, no confirmed blocker | `PASS`. Record advisories separately and continue to the authorized handoff. |

Count independent reviews per PR, or per unit for local delivery. Before first dispatch, record round 1 and the frozen identity in the run record. Record the attempt token, violated rules, evidence and verdict against that round. Resume from that record. Verify the candidate identity before dispatching a replacement or accepting new evidence.

- A fix or other change to the reviewed candidate needs a new freeze and uses round 2. After round 2, a changed candidate has no review available. Leave it unpublished and report the exhausted budget.
- Supplementing evidence or replacing an interrupted reviewer on the same frozen candidate keeps the round. Apply the existing time, token and recovery budgets. If the evidence stays incomplete, leave the unit pending.
- A confirmed failed build or acceptance check can require a correction before a first review. Record the failed rule, including for pre-freeze fixes. If a check or review on the corrected candidate finds that rule violated again, stop immediately and use the failed-unit handoff. A different input, file or entry point can violate the same rule.
- On a round 1 blocker, assign the [correction](implement.md#correction-assignment) unless recurrence already requires replanning. Any confirmed blocker at round 2, including a new one or a failed acceptance check after the verdict, goes straight to the failed-unit handoff.

Defer new advisory P2 findings outside the change. Confirmed blockers take the correction or replan route above. Record their locations together in one authorized follow-up issue or one pending follow-up in the run record. If only advisories remain and required checks pass, ask the requester for merge under the existing authorization rules. If the requester adopts an advisory, record the scope revision and acceptance criterion. Retain the review count for the original unit. Before an authorized commit, recompute identity and compare the committed bytes with the frozen copy.

## Failed-unit sub-issue and replan

1. Stop the unit. Save the candidate, failed checks or verdict, attempted fixes and unresolved blockers.
2. Locate the parent in the task or run record. Record a stable run/unit marker. On resume check the saved child ID, parent and repository for that marker.
3. Create one native child with the marker in its body, expected and observed behavior, evidence, attempts and acceptance criteria. Save its ID before attaching it. Verify the relationship. Retry a partial attach using that child.
4. Replan with the requester in the long-run coordinator session, or dispatch a fresh planner on the short route. Check for [growth into a long run](kickoff.md#when-a-short-run-grows) at this decision. For recurring defects, name the assumption that allowed the rule to fail again and a probe whose outcome distinguishes competing explanations. Use available evidence or run the authorized probe. If blocked, mark the cause unresolved and make the probe the child's first step. Require a revised approach, bounded work and a check that detects the original failure. Accept under `plan.md`, save the plan locally and in the child body, and verify the link and plan. Reuse an accepted plan on resume. The child unit keeps the parent unit's worktree ([Reuse worktrees](kickoff.md#reuse-worktrees), option 1).
5. If the parent is unclear or tracker writes are unavailable or restricted, save the issue body, run the replan locally and record the exact pending tracker operation.

Leave the original unit unresolved. The handoff is complete only with a verified child relationship and accepted plan on the child. End the unit after step 4, or after step 5 when the tracker operation is pending. Implementing that plan is a separately scoped unit. Do not dispatch it without the requester's words. A replan does not give the original unit more corrections.

Record the verdict, identity, blockers, verified checks, evidence gaps and round count in the run record. Link the detailed report.
