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

## How it works

```mermaid
flowchart TD
    issue["Share the issue"] --> brief["Check the proposed change and tests"]
    brief --> confirm["You confirm"]
    confirm --> run["Save the settings and start or reuse one run"]
    run --> build["Plan, make the change, and test it"]
    build --> review["An independent reviewer checks the same version"]
    review -->|Review and required checks pass| pr["Open the PR and share the link"]
    review -->|A fix is needed| fix["Fix and test again, up to twice"]
    fix --> review
    review -->|Still blocked after two fixes| child["Open a sub-issue and make a new plan"]
```

### What has been tested?

| Path | Coverage |
| --- | --- |
| Issue to PR | A supervised live run went from [issue #17](https://github.com/0xroylee/skill-mono/issues/17) to [PR #21](https://github.com/0xroylee/skill-mono/pull/21). The PR contained the exact version the reviewer passed. The controller handled permissions, the commit, push and PR. |
| Lost reply | Separate live Paseo tests recovered the original run after a lost launch reply and confirmed the original assignment after a lost send reply. Concurrent confirmations and missing evidence also have [automated tests with a simulated dispatcher](test/dispatch-once.test.mjs). |
| Fix and review again | The live issue passed its first review. A live run that needs a fix, and one that reaches the two-fix limit and opens a sub-issue, are still untested. |

The [benchmark](bench/initial-delivery.mjs) measures local handoff and retry time. A fully unattended issue-to-PR run is still unverified.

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

### Compare intake question grouping

From this checkout, preview the [suite](bench/intake-questions/suite.json) without using a model:

```sh
bun automation/coffee-bean/bench/run-suite.mjs --suite intake-questions --dry-run
```

Remove `--dry-run` to run 12 fresh Claude Code sessions with your signed-in subscription. Node also runs the same script. The runner needs Git history containing both configured commits. Each case uses an empty workspace, the selected revision’s intake instructions and policy, a scripted requester, and one simulated read-only tracker in the conversation. Local skills, native tools and real trackers are disabled. This isolates the questioning step; it does not exercise product code discovery or task delivery.

The runner validates the suite before launch, then saves the resolved cases, skill texts, policy and A/B schedule in `run.json`. It prints the private output directory. Pass `--out NEW_DIRECTORY` to choose one. Per-trial records contain the conversation, question rounds, status, tokens (including separate cache counts) and elapsed time. The requester supplies only answers to recognized choices; it holds dependent answers until their prerequisite was chosen on an earlier turn. The fixture protocol uses exact option names so scoring is deterministic.

Read `summary.json` by case. Both versions must collect the required choices and return them in the structured brief. In the independent case, compare how many question rounds it took. In the dependent case, asking about notifications before the waitlist decision fails. Costs and timing compare matched passing pairs only. Missing usage is `null`. Exit 0 means the behavior checks passed, 1 means a scored failure, and 2 means configuration or execution was incomplete. Infrastructure errors stop further launches. Inspect the transcripts when assessing the wording or accuracy of free-text explanations.

## Worker context

Edit the [skill allowlist](skills/intake-task/references/skill-policy.json) to change which skills a role reads by default and which task conditions add others. Intake reads `intake-task`, the coordinator reads `run-paseo-workflow`, and a map worker reads `create-product-feature-map`. Ordinary planner, builder, fixer and reviewer assignments start with zero additional skill bodies. For example, a visual change adds `pr-review-with-screenshots` only to the reviewer.

| Allowlisted source | Entries |
| --- | --- |
| This repo and its installed skills | `intake-task`, `run-paseo-workflow`, `create-product-feature-map`, `design-automation-flow`, `pr-review-with-screenshots`, `bug-faq`, `review-skill` (explicit skill review), `init-agents` (explicit setup) |
| [Matt Pocock’s skills](https://github.com/mattpocock/skills/tree/fe3b143d813e0d9f0b22531e4e4c5f239745d643/skills), trusted local copies or pinned upstream | `grilling`, `codebase-design` |
| [Cursor pstack](https://github.com/cursor/plugins/tree/eb55343ae3a4756eb49fee9367d1e870992414b4/pstack), pinned checkout or remote file | `pstack-never-block-on-the-human`, `pstack-idempotency`, `pstack-prototype` (playbook), `pstack-statechart`, `pstack-blast-radius`, `pstack-benchmark-checklist` (explicit comparison) |

From the repository root, list every source and its exact file without loading any instructions:

```sh
node skills/intake-task/scripts/skill-scope.mjs --catalog
```

[Worker launch controls](../../skills/run-paseo-workflow/references/worker-context.md) explain how to load just the selected files and verify a hard host limit. The host may still advertise other installed skills.
