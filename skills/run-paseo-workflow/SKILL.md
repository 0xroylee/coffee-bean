---
name: run-paseo-workflow
description: Run or resume confirmed design, implementation or independent review in Paseo, or compare workflow runs.
---

# Run Paseo workflow

Invoke `/run-paseo-workflow` in Claude Code, `$run-paseo-workflow` in Codex, or `/skill:run-paseo-workflow` in Pi. A confirmed delivery handoff from `intake-task` also selects this workflow. Resume an existing run from its record.

## Route the request

Start a new delivery with the target repo's issue. If invoked directly, use [intake](../intake-task/SKILL.md) in place, then continue on confirmation. Reuse the same confirmed brief and permissions. Record the request class at kickoff and use the target project's entry points and checks.

| Request | Completion |
| --- | --- |
| Question or status | The coordinator answers from the available evidence. |
| Design only | Follow the selected planning route. Return its validated design and acceptance scenarios. For automation design, supply [design-automation-flow](../design-automation-flow/SKILL.md). |
| Review only | Freeze the named candidate. Return findings and a verdict on the named candidate. The reviewer must be independent of its authors. |
| Implementation | Deliver the change with its agreed checks and review evidence. For an authorized PR, follow the [Coffee Bean loop](../intake-task/references/review-to-pr.md) from first freeze through publication. |
| Workflow comparison | Use [Compare runs](references/compare-runs.md) before the first trial. |

## Who does the work

The coordinator chooses whether to do the work or use a subagent. Delegate when a second perspective, specific capability or independent unit is worth the context and coordination it costs. A useful assignment says what outcome matters, why this worker can help and what evidence will settle the question. The worker chooses how to get there.

Use the [confirmed routes](../intake-task/references/repo-config.md#choose-a-project-preset) for a run with a project preset. For Mixed, use the coordinator route that matches the confirmed run length. Keep the role table's conditional choices for planning, mechanical edits and consequential reviews when a pinned override permits them. Record the selected route in the run evidence. Honor explicit role and model choices. When the brief or publication route promises independent review, the verdict must come from someone who did not write the candidate and must cover its current identity. Reuse qualifying evidence. For a local change that calls only for verification, report the checks actually run.

## Roles

Worker entries give the defaults for delegated work. An explicit role override also applies when the coordinator performs that role directly.

| Role | Paseo provider and model | Effort |
| --- | --- | --- |
| Short-run coordinator | `claude` / `claude-sonnet-5-5` | `high` |
| Long-run coordinator and planning partner | `claude` / `claude-opus-5-5` | `high` |
| Planner, when selected | `claude` / `claude-opus-5-5` for a [bounded planning question](references/plan.md#choose-the-planner). | `medium` |
| Specialist planner, when selected | `claude` / `claude-fable-5-1` or `pi` / `openai-codex/gpt-6.2-astra` | `high` |
| Build and fix | `codex` / `gpt-6.1-terra`, Fast | `high` |
| Mechanical edit with known pattern and acceptance check | `codex` / `gpt-6-luna`, Fast | `high` |
| Independent review | `codex` / `gpt-6.2-sol`, or `gpt-6.2-astra` for consequential trade-offs | `high`, or `xhigh` for broad or unusually complex work |

Honor explicit model, effort, speed, harness and billing choices. The opt-in Claude build route is `claude-sonnet-5-5` at `high`. Pi's `openai-codex` uses the subscription. An API route requires explicit selection. Fixes keep the unit's build route. Verify Fast on the worker turn unless the user selected another speed. Stop the assignment on a route mismatch.

Use the [intake routing rule](../intake-task/references/handoff.md#choose-the-coordinator) before detailed planning. Keep one coordinator session through planning, the first build and resume. If a short run grows, [switch at the next planning decision](references/kickoff.md#when-a-short-run-grows). The coordinator settles conflicting evidence and accepts plans. Use `xhigh` for decisions spanning units, dependencies or competing designs. Use `max` for consequential evidence still in conflict after `xhigh`, or costly-to-reverse choices with several supported options. Record the reason and evidence, then return to the selected routine effort. Change managed effort on the same agent ID. For unmanaged sessions follow kickoff's user-change procedure.

## Stage references

Read the reference for the active stage. At launch, use [worker context](references/worker-context.md) to resolve required skills and optional methods on the worker’s host. Paseo owns roles, budgets, permissions and verdicts.

| When | Read and act |
| --- | --- |
| Kickoff or resume | [Kickoff](references/kickoff.md) and [boundaries](references/safety-boundaries.md) §§1–2. Record the owner, authorization, workspace, budgets and coordinator checks. |
| Worker launch | [Launch gate](references/launch-gate.md). Verify the attempt token and effective route before a new worker receives work. |
| Plan | [Plan](references/plan.md). Select the planner and validate the plan. |
| Build | [Implement](references/implement.md) and boundaries §3. Parallel units need disjoint files and separate worktrees. [Reuse a worktree before creating one](references/kickoff.md#reuse-worktrees). Serialize import codemods. |
| Review or correct | [Review](references/review.md) and boundaries §4. Freeze the candidate and apply the verdict, review round limit and sub-issue handoff. |
| Timeout or failed attempt | [Recovery](references/recovery.md). Reconcile the existing worker before retrying. |
| Finish or publish | [Finish](references/finish.md) and boundaries §7. Accept only the current attempt's evidence. |

Give each worker the applicable [boundaries](references/safety-boundaries.md). Record who wrote the candidate for review. Commits, pushes and PRs require user authorization. Shared-branch merges, deployment and live-system calls each require separate explicit authorization. A design-only run ends before building, scheduling or enabling a trigger. Use [STE rules](references/ste-rules.md) when editing boundary text.

Run records live under `~/.local/state/paseo-plan-build-review/<run>/`. `PASEO` means the CLI resolved at kickoff.

- Claude session ID: ${CLAUDE_SESSION_ID}
