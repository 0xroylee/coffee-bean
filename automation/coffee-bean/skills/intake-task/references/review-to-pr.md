# Deliver a reviewed pull request

Use this route for confirmed GitHub implementation-to-PR work. The active Paseo coordinator drives the loop. Pass the absolute path to this guide and its [publication helper](../scripts/open-reviewed-pr.mjs) in the handoff.

## Carry the run through review

At intake, confirm implementation, the checks, commit, push to the unit branch, and opening the PR in the target repo. Reuse explicit authorization for this scope. Record the base repo and branch, head repo and a fresh branch owned by this run. Keep one coordinator and reuse the existing run record after interruption.

1. Plan, build, and run the project's checks. Stage the complete candidate in the isolated worktree before freezing it. Verify all intended changes are staged and each staged path belongs to the unit. Record the baseline, freeze identity and full Git tree ID from `git write-tree`.
2. Dispatch an independent reviewer. Have it check that the index matches the recorded tree (`git diff --cached --quiet "$tree" --` must exit 0), inspect the staged diff and baseline, verify the frozen identity at both ends, and include `Reviewed-tree: <full tree ID>` before its final `VERDICT: …` line. Only the current attempt can settle this candidate.
3. Consume the verdict immediately. On `NEEDS_CHANGES`, fix confirmed blockers, freeze again and dispatch another independent review. Follow Paseo's two-fix limit and earlier recurring-defect handoff. On exhaustion, create or reuse one linked sub-issue, record its new plan and end this unit. On `INSUFFICIENT_EVIDENCE`, collect the missing evidence and re-review within the existing time, token and recovery budgets. A waiting reviewer stays on the same attempt. Ordinary progress and stage transitions need no further requester input.
4. On `PASS`, record publication as pending and continue in the same run. On resume, reconcile the recorded review, commit, remote head and PR before retrying the first incomplete step. If the candidate changes, return to freeze and review. A material scope change or missing permission blocks only the affected work.

## Publish and finish

Check that the authorized commit contains the exact reviewed tree on the recorded baseline. Push that commit to the unit's recorded branch. Use a normal push and reconcile any conflicting or uncertain remote result. Retain the current review report and full commit SHA in the run record.

From the coordinator host, use the installed intake skill and an authenticated GitHub CLI. Supply the real base branch, the unit branch, and the English PR body with the review and check results. For a fork, add `--head-repo OWNER/REPO`.

```sh
node "$intake_skill/scripts/open-reviewed-pr.mjs" \
  --repo "$repo" --base "$base" --head "$branch" --sha "$reviewed_commit" \
  --review "$review_report" --title "$title" --body-file "$pr_body"
```

The helper checks the remote commit and reviewed tree, looks up the PR by base and head, and creates one when needed. Record its verified URL to complete the run. A lookup error, closed PR or mismatched head leaves publication pending. Reconcile transient failures within the recorded budget. Report a persistent blocker with the last verified state. Merging and deployment are separate actions.
