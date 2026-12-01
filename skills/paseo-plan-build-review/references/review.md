# Freeze, independent review, corrections

Read this when a candidate is ready for review.

## Freeze

Stop all writers. Record repository, workspace, base commit, and every staged, unstaged and untracked change; preserve unrelated user edits. Bind a content identity to the whole candidate (matching `HEAD` alone does not cover uncommitted content):

```sh
{ git diff <base> --binary; git ls-files --others --exclude-standard | LC_ALL=C sort | while IFS= read -r f; do printf '%s  %s\n' "$(shasum -a 256 "$f" | cut -d' ' -f1)" "$f"; done; } | shasum -a 256
```

Keep a copy of the candidate (`tracked.diff`, `untracked/`, `status`, `sha256`) under `candidates/<unit>-<n>/` so later reviews can diff candidates and the commit can be checked against the reviewed bytes.

## Dispatch one reviewer

Use the verified review route and a fresh worker. Before dispatch, apply the remaining-budget check in `kickoff.md`. For review-only requests, freeze the named tree or PR, omit build artifacts that do not exist, and finish with the verdict.

Give the worker a brief with six sections:

1. **Candidate.** Workspace, base, HEAD, status, identity and command to recompute it at start and end. Any mismatch yields `INSUFFICIENT_EVIDENCE`.
2. **Inputs.** State the goal, ownership, acceptance criteria and applicable repo rules. Link the unit assignment, plan, decisions, implementer's claims and coordinator checks by path. Supply a result and evidence location per check. Open full logs or history to resolve a specific claim.
3. **Severity.** A blocker must violate an acceptance criterion, supported behavior, or explicit repo or ownership rule. Give expected versus observed and the smallest decisive evidence: a failing check, matched capture, or direct source proof. Group findings with the same cause. Other improvements are advisory.
4. **Scope.** On first review inspect the full unit diff and verify its acceptance criteria. Trace affected callers and relevant failure modes. For an interface change, use `codebase-design` to check interfaces, depth, seams and adapters against the plan. If the plan says module design is N/A, check that assumption. Apply the same blocker rule to design findings.
5. **Permissions.** Copy `safety-boundaries.md` §4 and list authorized commands. For visible UI use the same reviewer and `pr-review-with-screenshots`. Name required skills and their paths on the reviewer's host (`~/.codex/skills/<name>/SKILL.md` or the Claude equivalent). Record a missing skill as a limit.
6. **Result.** Give the checkpoint and report paths. Record attempt token, start/end identities, findings by severity with `path:line`, commands, outcomes and limits. End with one verdict.

### Reviewing a correction

Give the fresh reviewer the previous frozen candidate and report paths, open blockers, the diff since that freeze and the checks affected by it. Recheck each blocker on the current candidate. Follow changed dependencies, shared selectors, config and consumers wherever they could invalidate earlier evidence. A layout fix in a shared class can require checking a second screen even if that screen's file did not change.

The verdict covers the whole current unit. Cite prior verified evidence only where inputs, behavior and relevant dependencies still match. Run required current-candidate checks. If the prior freeze or evidence cannot be matched, or the effects cannot be bounded, review the full diff. On a worker replacement use the full coverage required by `recovery.md`.

## Decide and act

| On the frozen candidate | Verdict and action |
| --- | --- |
| Identity mismatch | `INSUFFICIENT_EVIDENCE`. Freeze again. |
| Confirmed blocker | `NEEDS_CHANGES`. In an implementation run assign only confirmed blockers. |
| Required evidence missing, no confirmed blocker | `INSUFFICIENT_EVIDENCE`. Collect evidence and obtain a fresh verdict. |
| Required checks pass, no confirmed blocker | `PASS`. Record advisory items separately. |

Round 0 is the initial build. A confirmed failed acceptance check can start a correction even when the worker could not produce a reviewable candidate. Before each correction record its number and attempt token. Replacing a worker on that assignment keeps the number. Evidence collection and infrastructure recovery spend no correction. User adoption of an advisory item needs a scope revision and acceptance criterion. Preserve the count for original findings.

After the second correction, or earlier if consecutive reviews find the same defect class, send unresolved blockers to the handoff below. A confirmed failed acceptance check qualifies even without a reviewable candidate. A tooling outage follows recovery. Before an authorized commit, recompute identity; compare committed bytes, including new files and any hook changes, with the frozen copy.

## Failed-unit sub-issue and replan

1. Stop the unit. Save the candidate, failed checks or verdict, attempted fixes and unresolved blockers.
2. Locate the parent in the task or run record. Record a stable run/unit marker. On resume check the saved child ID, parent and repository for that marker.
3. Create one native child with the marker in its body, expected and observed behavior, evidence, attempts and acceptance criteria. Save its ID before attaching it. Verify the relationship. Retry a partial attach using that child.
4. Dispatch a fresh planner on the selected route. Require the cause of the failed fixes, revised approach, bounded work and acceptance checks. Accept under `plan.md`, save the plan locally and in the child body, and verify both the link and plan. Reuse an accepted plan on resume.
5. If the parent is unclear or tracker writes are unavailable or restricted, save the issue body, run the replan locally and record the exact pending tracker operation.

Leave the original unit unresolved. The handoff is complete only with a verified child relationship and accepted plan on the child. Implementing that plan is a separately scoped unit.

Record the verdict, identity, blockers, verified checks, evidence gaps and round count in the run record. Link the detailed report.
