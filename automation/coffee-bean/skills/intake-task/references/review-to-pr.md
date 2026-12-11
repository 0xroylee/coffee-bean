# Deliver a reviewed pull request

Use this route for confirmed GitHub implementation-to-PR work. The active Paseo coordinator drives the loop. Pass the absolute path to this guide and its generated `scripts/open-reviewed-pr.mjs` helper in the handoff.

## Carry the run through review

At intake, confirm implementation, the checks, commit, push to the unit branch, and opening the PR in the target repo. Reuse explicit authorization for this scope. Record the base repo and branch, head repo and a fresh branch owned by this run. Keep one coordinator and reuse the existing run record after interruption.

1. Plan, build, and run the project's checks. Stage the complete candidate in the isolated worktree before freezing it. Verify all intended changes are staged and each staged path belongs to the unit. Record the baseline, freeze identity and full Git tree ID from `git write-tree`.
2. Obtain an independent review of the frozen tree. Reuse a verified review that covers this tree and scope, or assign a reviewer. The review must check that the index matches the recorded tree (`git diff --cached --quiet "$tree" --` must exit 0), inspect the staged diff and baseline, verify the frozen identity at both ends, and include `Reviewed-tree: <full tree ID>` before its final `VERDICT: …` line. Only a verified report for the current attempt can settle this candidate. For Lark release evidence, `implementerRunId` identifies the actual writer, including the recorded coordinator when it built directly. The reviewer is a separate verified reviewer run.
3. Apply the “Decide and act” in the installed `run-paseo-workflow/references/review.md` to each PR. Round 1 is the first independent review. A corrected candidate gets round 2. Replan on a repeated rule violation after a correction or any confirmed blocker at round 2. For missing evidence, hold publication and complete the current round on the same tree within its budgets.
4. On reviewer `PASS`, run the acceptance check below before recording publication as pending, committing or pushing. Route its verdict through step 3. On resume, reconcile the review round, verified tree, commit, remote head and PR. A changed tree needs a remaining review round. A material scope change or missing permission blocks only the affected work.

### Verify required checks

When intake pins a settings file, use that exact file as `--required-checks` for acceptance and publication, including on resume. For a handoff without pinned settings, follow the procedure below.

At kickoff, save the confirmed check IDs and recorded baseline outside the candidate in `required-checks.json`. Keep that list independent of the results. Use an empty list only when the confirmed brief explicitly has no required checks.

```json
{"baseline_commit":"<base commit SHA>","required_checks":["cli.first-row"]}
```

Run each check against the frozen candidate. Save the project's assertion results in `receipts.json` outside the checkout. Each receipt identifies the baseline and tree actually tested. For example, a CLI compatibility check compares both stdout and exit code. Keep the underlying evidence with the run.

```json
[{"required_check":"cli.first-row","baseline_commit":"<base commit SHA>","candidate_tree":"<tested tree SHA>","status":"PASS"}]
```

Run this from the target worktree. Exit 0 accepts the reviewed tree, exit 1 routes confirmed failures to correction, and exit 2 requires evidence. On resume, recover the requirements from the confirmed brief and use verifiable results for the same baseline and tree. Rerun any missing or stale check.

```sh
node "$intake_skill/scripts/open-reviewed-pr.mjs" --check-only \
  --tree "$(git write-tree)" --review "$review_report" \
  --required-checks "$required_checks" --receipts "$receipts"
```

## Publish and finish

Check that the authorized commit contains the exact reviewed tree on the recorded baseline. Push that commit to the unit's recorded branch. Use a normal push and reconcile any conflicting or uncertain remote result. Retain the current review report and full commit SHA in the run record.

Prepare the PR body under the delivery PR body rule in `finish.md` of `run-paseo-workflow`. For an `osu-xyz/interface` PR, after review passes, capture the guide locally on the reviewed head’s QA stack and prepare the numbered `## How to test` steps and collapsed `guide-steps.json` in the body before the helper publishes it ready. Once the PR exists, upload the captured images using the QA and upload steps in “Review with screenshots” in `~/codebase/osuo-mono/skills/shared/references/run-contract.md` and update the body with their links before finishing the unit. The helper checks for the heading and a numbered step, not image links. After the bot reviews the published head, if the guide was added or changed later, post one `/osu review` on that head to request a fresh review. The bot merges only if the PR is otherwise eligible under its policy, labels, CI and confidence. See “Review with screenshots” in the run contract for the current-head check and the new run’s result. Follow the guide and capture rules in `run-paseo-workflow/references/finish.md`.

From the coordinator host, use the installed intake skill and an authenticated GitHub CLI. Supply the real base branch, the unit branch, and the English PR body with the review and check results. For a fork, add `--head-repo OWNER/REPO`.

```sh
node "$intake_skill/scripts/open-reviewed-pr.mjs" \
  --repo "$repo" --base "$base" --head "$branch" --sha "$reviewed_commit" \
  --tree "$tree" --review "$review_report" --required-checks "$required_checks" --receipts "$receipts" \
  --title "$title" --body-file "$pr_body"
```

Before creating a PR, the helper records a durable branch-pair claim in `~/.local/state/coffee-bean/pr-publication` (private to the host user). Keep this directory across retries and concurrent runs. If creation has an uncertain outcome and the PR is not yet visible, the helper stops without creating again; check GitHub and retry when the PR appears. The pending message identifies the claim for investigation. Do not remove it unless the prior attempt has been conclusively reconciled.

The helper rechecks acceptance before contacting GitHub, verifies the remote commit and reviewed tree, looks up the PR by base and head, and creates one when needed. Record its verified URL to complete the run. A lookup error, closed PR or mismatched head leaves publication pending. Reconcile transient failures within the recorded budget. Report a persistent blocker with the last verified state. Merging and deployment are separate actions. A merge without the requester's words is allowed only under the low-risk exception in `run-paseo-workflow` `safety-boundaries.md` §1 item 3.

If the target repo has a review bot that reviews each new head of a ready PR automatically, that automatic run is the PR's review. A permission to post a review request (for example `/osu review`) does not instruct you to post one. The standing authorization in `osu-xyz/interface` covers only the one `/osu review` after the checked guide update on the current head described above. A comment after an incomplete automatic run requires the user’s separately recorded authorization. A request posted beside the automatic run reviews the same head twice.

When the request or base repo calls for module or feature labels, run `label-pr-by-area` against the verified PR and reviewed head. Report its label result alongside the URL. If labeling is pending, retry on the existing PR.
