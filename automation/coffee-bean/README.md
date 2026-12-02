# Coffee Bean

Coffee Bean takes a GitHub issue, makes the change, tests it, and opens a pull request (PR) for you to review.

## Start a task

1. [Install the skills](../../README.md#install-on-a-paseo-host) once. Open Codex in the repo you want to change.
2. Paste the prompt below and replace `<issue URL>` with your GitHub issue link. In Claude Code, use `/intake-task`.

   ```text
   $intake-task Help me with <issue URL>. Tell me what you’ll change and how you’ll test it.
   ```

3. Check the proposed change and tests. If they look right, reply **“Go ahead. Make the change, test it, get it reviewed, and open a PR.”** Coffee Bean sends you the PR link when it’s ready.

If the reply gets lost, stay in the same chat and say **“Check the status of the same issue and continue the existing run.”** If you see `pending`, Coffee Bean hasn’t confirmed delivery yet.

**Settings are optional.** Use the defaults to start. To set checks or models for your repo, see the [settings example](skills/intake-task/references/repo-config.md).

<details>
<summary>Issue forms and workflow steps</summary>

You can also ask Coffee Bean to file an issue from chat. To offer a form, copy [task.yml](issue-template/task.yml) into the product repo’s `.github/ISSUE_TEMPLATE/` directory. When editing this repo’s template, also update [its GitHub copy](../../.github/ISSUE_TEMPLATE/task.yml).

| Stage | Owner and handoff |
| --- | --- |
| Intake | [intake-task](skills/intake-task/SKILL.md) finds or files the issue. The host’s `grilling` skill or the interview steps in `intake-task` resolve open decisions. |
| Automation design | For automation requests, [design-automation-flow](skills/design-automation-flow/SKILL.md) identifies triggers, effects, failure recovery and acceptance scenarios during intake and planning. |
| Confirmation | The requester confirms the outcome, scope, route, acceptance check and permitted actions. Intake-only ends with the brief. |
| Delivery | [run-paseo-workflow](../../skills/run-paseo-workflow/SKILL.md#route-the-request) receives the confirmed brief once. Design returns a specification and dry-run scenarios. Review returns a verdict. For implementation, confirm commit, branch push and PR creation once. The coordinator [loops through independent review and opens the PR](skills/intake-task/references/review-to-pr.md), with [up to two fix rounds before a sub-issue and replan](../../skills/run-paseo-workflow/references/review.md#failed-unit-sub-issue-and-replan). |

</details>

## Optional pstack skills

Browse [pstack on GitHub](https://github.com/cursor/plugins/tree/main/pstack) for the latest skills and playbooks. Coffee Bean’s stage instructions link to the [tested pstack revision](https://github.com/cursor/plugins/tree/eb55343ae3a4756eb49fee9367d1e870992414b4/pstack). Follow the link for the decision at hand. Cursor users with pstack installed can open the corresponding skill or playbook. On a Codex, Claude or Pi host, read the file under the same `pstack/skills/` path in a checkout of that revision, or use the pinned source when network access is available. For `statechart`, the checkout also supplies its scripts. Use the existing project checks when an optional method or toolchain is unavailable.

## Configure a product repo

Commit an optional [`.coffee-bean/config.json`](skills/intake-task/references/repo-config.md) in the product repo to set required checks and role models or effort. Intake pins the effective settings at the confirmed baseline. Run the settings helper with Bun or Node.

## Check a handoff

| Input | Expected result |
| --- | --- |
| A new issue without requester confirmation | Intake can prepare the brief. Zero Paseo runs. |
| The requester confirms the design route | One design handoff for that repo, issue and scope revision. Zero builds or deployments. |
| The same confirmation arrives twice | The [managed handoff](skills/intake-task/references/handoff.md) returns the same coordinator ID to both deliveries. One caller owns the initial assignment. |
| The initial assignment reaches the coordinator but the send receipt is lost | Reconcile the exact user message from the recorded coordinator’s activity. Missing evidence leaves delivery pending. |
| A launch succeeds but its receipt is lost | Reconcile with the existing worker before dispatching again. |
| A confirmed implementation needs one correction, then passes | Fix and re-review automatically. Commit and push the reviewed tree, open one PR, and record its verified URL. |
| PR creation succeeds but the worker loses the response | Resume from publication and verify the existing PR and head SHA. |
| Two corrections leave blockers | Link one sub-issue and its new plan. End the unit without publishing a passing PR or dispatching the child. |

Run `node automation/coffee-bean/bench/initial-delivery.mjs` from the repo root to [benchmark managed delivery](bench/initial-delivery.mjs) with Node and Bun on the same local mock transport. The benchmark checks send counts and message IDs before reporting latency.

## Worker context

Edit the [skill allowlist](skills/intake-task/references/skill-policy.json) to change which skills a role reads by default and which task conditions add others. Intake reads `intake-task`, the coordinator reads `run-paseo-workflow`, and a map worker reads `create-product-feature-map`. Ordinary planner, builder, fixer and reviewer assignments start with zero additional skill bodies. For example, a visual change adds `pr-review-with-screenshots` only to the reviewer.

| Allowlisted source | Entries |
| --- | --- |
| This repo and its installed skills | `intake-task`, `run-paseo-workflow`, `create-product-feature-map`, `design-automation-flow`, `pr-review-with-screenshots`, `bug-faq`, `init-agents` (explicit setup) |
| [Matt Pocock’s skills](https://github.com/mattpocock/skills/tree/fe3b143d813e0d9f0b22531e4e4c5f239745d643/skills), trusted local copies or pinned upstream | `grilling`, `codebase-design` |
| [Cursor pstack](https://github.com/cursor/plugins/tree/eb55343ae3a4756eb49fee9367d1e870992414b4/pstack), pinned checkout or remote file | `pstack-never-block-on-the-human`, `pstack-idempotency`, `pstack-prototype` (playbook), `pstack-statechart`, `pstack-blast-radius`, `pstack-benchmark-checklist` (explicit comparison) |

From the repository root, list every source and its exact file without loading any instructions:

```sh
node skills/intake-task/scripts/skill-scope.mjs --catalog
```

[Worker launch controls](../../skills/run-paseo-workflow/references/worker-context.md) explain how to load just the selected files and verify a hard host limit. The host may still advertise other installed skills.
