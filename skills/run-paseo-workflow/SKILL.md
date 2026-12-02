---
name: run-paseo-workflow
description: Deliver a confirmed task through Paseo with a design-only, implementation or independent review route, including replanning for unresolved fixes.
---

# Run Paseo workflow

Invoke `/run-paseo-workflow` in Claude Code, `$run-paseo-workflow` in Codex, or `/skill:run-paseo-workflow` in Pi. A confirmed delivery handoff from `intake-task` also selects this workflow. Resume an existing run from its record.

## Route the request

For a new delivery task, start at the target repo's GitHub issue and use the [intake procedure](../intake-task/SKILL.md) through confirmation. If invoked here directly, perform that intake in place and continue here once confirmed. Reuse a previously confirmed brief and its authorization. General questions and status checks go directly to the coordinator.

Use the target project's language, setup, supported entry points and checks. Select evidence for the actual change (for example, an API response, CLI exit status, data invariant, document link or UI screenshot).

Record the request class at kickoff. For a question, the coordinator answers directly. For a review, freeze the named candidate, dispatch one independent reviewer and report findings. For implementation, plan → build → freeze and review → correct or replan → finish.

When the implementation brief includes a PR, follow the [Coffee Bean loop](../intake-task/references/review-to-pr.md) from the first freeze through publication. Resume at the recorded stage.

For an explicit workflow comparison, read [Compare runs](references/compare-runs.md) before the first trial. A question about an existing comparison can be answered from its recorded evidence.

For **design only**, dispatch the plan role with the confirmed brief, validate its design and acceptance scenarios, and finish. For an automation, supply [design-automation-flow](../design-automation-flow/SKILL.md) to the planner. Build, deploy, schedule or enable a live trigger only when authorized for that action.

## Roles

These are the default routes. Resolve every role from [role configuration](references/role-config.md) when a configuration exists; otherwise the default applies.

| Role | Key | Paseo provider and model | Effort |
| --- | --- | --- | --- |
| Coordinator | `coordinator` | `claude` / `claude-sonnet-5-5` | `high` for routine decisions |
| Planning entry | `planning-entry` | `claude` / `claude-opus-5-5` completes the plan or selects one specialist [at planning time](references/plan.md#choose-the-planner). | `medium` |
| Specialist planner, when selected | `specialist-planner` | `claude` / `claude-fable-5-1` or `pi` / `openai-codex/gpt-6.2-astra` | `high` |
| Build and fix | `build` | `codex` / `gpt-6.1-terra`, Fast | `medium`, or `high` for an open correctness question |
| Mechanical edit with known pattern and acceptance check | `mechanical-edit` | `codex` / `gpt-6-luna`, Fast | `medium` |
| Independent review | `review` | `pi` / `openai-codex/gpt-6.2-sol`, or `openai-codex/gpt-6.2-astra` for consequential trade-offs | `high`, or `xhigh` for broad or unusually complex work |

Resolve each role once at kickoff and record the resolved provider, model, effort, speed and source in the run record. An unconfigured role keeps its default. A malformed or incomplete entry stops the run before the first launch.

Honor explicit model, effort, speed, harness and billing choices. An explicit route named by the user takes precedence over the configuration. The opt-in Claude build route is `claude-sonnet-5-5` at `high`. Pi's `openai-codex` uses the subscription. An API route requires explicit selection. Fixes keep the unit's build route. Verify Fast on the worker turn when the resolved speed is fast. Stop the assignment on a route mismatch.

Keep one coordinator per run. Return to the recorded owner on resume. The coordinator settles conflicting evidence and accepts plans. Use `xhigh` for decisions spanning units, dependencies or competing designs. Use `max` for consequential evidence still in conflict after `xhigh`, or costly-to-reverse choices with several supported options. Record the reason and evidence, then return to `high`. Change managed effort on the same agent ID. For unmanaged sessions follow kickoff's user-change procedure.

## Stage references

Read the reference for the current stage. Resolve named skills on the worker's host and give Pi a readable path. For optional pstack methods, read only the linked upstream file from a matching checkout or the pinned source. Give offline workers a readable file or the scoped instructions. If unavailable, use the stage's local procedure and report any evidence gap. Paseo owns the selected roles, budget, permissions and verdict.

| When | Read and act |
| --- | --- |
| Kickoff or resume | [Kickoff](references/kickoff.md) and [boundaries](references/safety-boundaries.md) §§1–2. Record the owner, authorization, workspace, budgets and coordinator checks. Resolve and record role routes. |
| Worker launch | [Launch gate](references/launch-gate.md). Start a fresh worker per attempt. Verify the token and effective route before sending work. |
| Plan | [Plan](references/plan.md). Use `codebase-design` for an interface change. Otherwise record the module-design N/A reason. |
| Build | [Implement](references/implement.md) and boundaries §3. Parallel units need disjoint files and isolated worktrees. Serialize import codemods. |
| Review or correct | [Review](references/review.md) and boundaries §4. A changed candidate needs a new verdict. After at most two fixes, hand unresolved blockers to a linked sub-issue and replan. |
| Timeout or failed attempt | [Recovery](references/recovery.md). Reconcile the existing worker before retrying. |
| Finish or publish | [Finish](references/finish.md) and boundaries §7. Accept only the current attempt's evidence. |

Copy the applicable boundary sections into assignments. Record coordinator edits permitted by §2 and disclose them to the reviewer. Commits, pushes and PRs require user authorization. Shared-branch merges, deployment and live-system calls each require separate explicit authorization. Use [STE rules](references/ste-rules.md) when editing boundary text.

Run records live under `~/.local/state/paseo-plan-build-review/<run>/`. `PASEO` means the CLI resolved at kickoff.

- Claude session ID: ${CLAUDE_SESSION_ID}
