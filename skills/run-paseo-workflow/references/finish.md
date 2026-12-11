# Finish: acceptance, publication, accounting, report

Read this when a unit or the run ends.

## Accept and publish

For every unit opening or updating an `osu-xyz/interface` PR, after independent review passes, capture the reviewed head locally on its QA stack before publishing: prepare `guide-steps.json`, captured images and numbered teammate steps. Follow `~/codebase/osuo-mono/skills/shared/references/verify-guide.md` and the QA and upload steps in “Review with screenshots” in `~/codebase/osuo-mono/skills/shared/references/run-contract.md`: one marked screenshot per step, desktop and mobile where screens differ. Put the steps in the `## How to test` PR body, with `guide-steps.json` in a collapsed `<details>` block, before the helper publishes it ready. For any step that cannot be captured, write 「没法自动截图：<原因>」; a change with no visible UI still needs text steps, each marked with its reason. Once the PR exists, upload the images using those upload steps and update its body with the image links before finishing the unit. The publication check requires heading `## How to test` and first step `1.`, not image links. After the bot reviews the published head, if the guide was added or changed later, post one `/osu review` on that head to request a fresh review. The bot merges only if the PR is otherwise eligible under its policy, labels, CI and confidence. See “Review with screenshots” in the run contract for the current-head check and the new run’s result; correction pushes to an already published `osu-xyz/interface` PR follow its stale-guide rule.

Accept a direct unit from its recorded diff or artifact and current checks. For a delegated unit, match the worker's report and evidence to the current attempt. Record the candidate identity and any required verdict before archiving owned, idle workers (`PASEO archive <id>`). Stop only agents or servers this run started; keep workers when asked; preserve reports and screenshots. Do not delete workspaces, unrelated agents or the daemon. Leave each unit's worktree clean, with its commits pushed or saved in the run record, so that a later unit can [reuse it](kickoff.md#reuse-worktrees).

Publication follows the authorization recorded at kickoff. Commit messages and PR bodies are English; the PR body states the review outcome as it is (`PASS`, or the exhaustion action's wording with the open findings), the checks run and by whom, what nobody verified, merge order for stacked branches, and any manual checks owed after landing. Never present a draft published under exhaustion action A as reviewed-and-passed.

## Mark the run's end

When the whole run ends, after the final report, write `run-end.json` beside `run-record.md`. Write it last, after every record update, and replace it atomically (write a temporary file, then rename):

```json
{"status": "finished", "at": "2026-12-08T02:00:00Z", "reason": "U1 published as #123; nothing owed"}
```

- `finished`: no agent of this run is needed again. Every unit is published, handed off or stopped, and no person owes this run an answer.
- `waiting`: a person owes an answer that resumes this run, such as an approval, a merge decision or an open escalation. Name it in `reason`.

A host can archive the run's remaining agents, including the coordinator, after `finished`, and keeps them while `waiting`. On resume, update the run record first, which makes the old marker stale, then write a new marker when the run ends again. A run without a marker is still running.

For a confirmed Coffee Bean implementation-to-PR run, follow the [reviewed PR handoff](../../intake-task/references/review-to-pr.md). Advance to publication when the review and the confirmed checks pass on the same candidate. Record the verified PR URL and reviewed head before reporting completion.

For CI failures, inspect the affected job's steps, logs, annotations and documented timeout. Record the observed cause or mark it unknown. Retry a confirmed transient failure only within the run's existing authorization and retry limit.

### Delivery PR body

The delivery PR body must include the acceptance case table: condition and action → outcome → check, with each result. It must describe supported failures and what each leaves behind. It must include a `## Accepted limits` section. Copy the verified accepted limits from the review brief. Write `None.` if no limit is accepted.

Each accepted limit must name the finding, who accepted it, when, and the reason. The owner or the repo maintainer accepts a limit. A P0 or P1 limit requires the repo maintainer. The coordinator does not accept limits.

## Token accounting

Report usage by role and by unit from the provider session files; subscription routes have no invoice, so give tokens, not money (Pi's `cost` field is an estimate at API list prices).

- **Codex**: rollouts under `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`, moved to `~/.codex/archived_sessions/` when the agent is archived. First line `session_meta.payload.cwd` identifies the worktree; the last `event_msg` with `payload.type == "token_count"` holds `info.total_token_usage` (`input_tokens`, `cached_input_tokens`, `output_tokens`, `reasoning_output_tokens`, `total_tokens`), cumulative for the session. `turn_context.payload.model` distinguishes the main model from `codex-auto-review` subagents.
- **Pi**: `~/.pi/agent/sessions/--<cwd slug>--/*.jsonl`; sum `message.usage` (`input`, `output`, `cacheRead`, `cacheWrite`, `totalTokens`, `cost.total`) over assistant messages; `model_change` gives the model.
- **Claude coordinator**: `~/.claude/projects/<cwd slug>/<session>.jsonl`; for `type == "assistant"` records take the largest `message.usage` snapshot per `message.id` (`input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`) and sum; split by timestamp to isolate one run inside a longer session.

## Final report

For an explicit comparison of workflow variants, follow [Compare runs](compare-runs.md).

For each unit give the verdict, blockers or evidence gaps, review rounds used, the rule behind each correction, checks and CI, any published PR, and next decision. For failed units include the child URL, parent link, replan and any pending tracker operation. Group related units when their outcomes match.

For an implementation run, compare the original delivery window with the actual finish and elapsed time from build start. Explain a miss using the recorded stages. If delivery stopped early, report the stopping point and time instead of a completed duration.

When the coordinator also builds, attribute its build turns to that unit once and keep the remaining coordinator usage separate. Report actual usage by role and unit, with cache reads, fresh input, output and elapsed time. Record coordinator effort changes and deviations with reasons. Include merge order for a stack, a path map for a move, or stage status for an incomplete run when it helps the reader act.
