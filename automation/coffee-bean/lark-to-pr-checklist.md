# Test Coffee Bean from a Lark request to a reviewed PR

The host's Lark connector owns the Lark side; this repo does not define a Lark integration. Assume it routes the thread to [intake](skills/intake-task/SKILL.md) and returns replies. Report delivery failures to the connector owner.

## Before you start

- [Install the skills](../../README.md#install-on-a-paseo-host); check Paseo access and `gh` authentication.
- Configure thread routing to intake. Choose a repo accepting test issues and PRs.
- Choose an ID, e.g. `CB-E2E-20261204-A`.

## Checklist

1. **Post a new request in a Lark thread.**
   - **Do:** Post a request with ID, repo, outcome and route: “File one issue in the target repo with this request ID in its body. Implement, review, commit, push the task branch and open a PR”.
   - **Observe:** Questions or a proposed brief in that thread.
   - **Pass / Fail:** Reply arrives: pass. Otherwise stop and report to the connector owner.
2. **Check the GitHub issue.**
   - **Do:** Run `gh issue list --repo <repo> --search "<request ID>" --state all`; open the match.
   - **Observe:** Request ID in its body.
   - **Pass / Fail:** One issue tied to the ID: pass; otherwise fail.
3. **Answer open questions in the same thread.**
   - **Do:** Answer in the original thread.
   - **Observe:** Questions about outcome, scope or permission; at most three independent questions per message.
   - **Pass / Fail:** Needed decisions answered and limits met: pass; otherwise fail.
4. **Check the brief.**
   - **Do:** Read the thread's brief.
   - **Observe:** Issue link, repo, affected user, outcome, scope, acceptance check, route and permitted actions; no Paseo permission prompts; proposed commit, task-branch push and PR creation.
   - **Pass / Fail:** All items present and correct: pass; otherwise fail.
5. **Confirm in the same thread.**
   - **Do:** Reply: “Go ahead. Make the change, test it, get it reviewed, and open a PR.”
   - **Observe:** Dispatch status and one run; repetition resumes it. `pending`: delivery unconfirmed.
   - **Pass / Fail:** `received` and one run: pass. If pending, wait or say “Check the status of the same issue and continue the existing run.” Second run or unconfirmed delivery: fail.
6. **Watch build and independent review.**
   - **Do:** Request the review report.
   - **Observe:** `Reviewed-tree: <full tree ID>`, final `VERDICT: PASS`, and checks passing on that tree. Blockers after two fixes lead to a linked sub-issue.
   - **Pass / Fail:** Verdict and checks above: pass. Blockers after two fixes: fail; record sub-issue. Missing evidence: no pass.
7. **Check the PR on GitHub.**
   - **Do:** Get the task branch from the run record or coordinator report. Run `gh pr list --repo <repo> --state all --head <branch>`, then `gh pr view <number> --repo <repo> --json headRefOid,body,url`. In a clone, run `git rev-parse <headRefOid>^{tree}`.
   - **Observe:** One PR on a fresh branch; acceptance table, review outcome, checks and `## Accepted limits`; head tree matching step 6.
   - **Pass / Fail:** All match: pass; otherwise fail. Obtain the commit locally if needed.
8. **See the PR link in the same Lark thread.**
   - **Do:** Compare the thread reply with step 7's URL.
   - **Observe:** Verified PR URL in that thread.
   - **Pass / Fail:** Matching URLs: pass; missing, different or elsewhere: fail. If Coffee Bean recorded it, report delivery failure to the connector owner.

## If something goes wrong

For a lost reply, say “Check the status of the same issue and continue the existing run.” Record the last state and missing evidence. Close sandbox test PR and issue afterwards; merging is separate.
