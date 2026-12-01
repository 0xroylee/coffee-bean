# Coffee Bean

Coffee Bean takes a task from a product repo’s GitHub Issues through clarification to a confirmed Paseo handoff.

**GitHub issue → `intake-task` → `grilling` → requester confirmation → `run-paseo-workflow`**

## Start a task

Use an existing issue in the target product repo, or ask to file one there from chat. Ordinary issues work. For this repo, open the [delivery task form](https://github.com/0xroylee/skill-mono/issues/new?template=task.yml). To offer a structured intake form in another repo, copy [task.yml](issue-template/task.yml) into its `.github/ISSUE_TEMPLATE/` directory. When editing this template, also update [skill-mono’s GitHub copy](../../.github/ISSUE_TEMPLATE/task.yml).

For example, in Codex enter `$intake-task Design the automation in issue #42. Return the design and dry-run scenarios.` In Claude Code use `/intake-task`.

| Stage | Owner and handoff |
| --- | --- |
| Intake | [intake-task](skills/intake-task/SKILL.md) finds or files the issue. The host’s `grilling` skill or the interview steps in `intake-task` resolve open decisions. |
| Automation design | For automation requests, [design-automation-flow](skills/design-automation-flow/SKILL.md) identifies triggers, effects, failure recovery and acceptance scenarios during intake and planning. |
| Confirmation | The requester confirms the outcome, scope, route, acceptance check and permitted actions. Intake-only ends with the brief. |
| Delivery | [run-paseo-workflow](../../skills/run-paseo-workflow/SKILL.md#route-the-request) receives the confirmed brief once. Design returns a specification and dry-run scenarios. Review returns a verdict. Implementation proceeds through build and independent review, with [up to two fix rounds before a sub-issue and replan](../../skills/run-paseo-workflow/references/review.md#failed-unit-sub-issue-and-replan). |

## Check a handoff

| Input | Expected result |
| --- | --- |
| A new issue without requester confirmation | Intake can prepare the brief. Zero Paseo runs. |
| The requester confirms the design route | One design handoff for that repo, issue and scope revision. Zero builds or deployments. |
| The same confirmation arrives twice | Both deliveries resolve to the same run. |
| A launch succeeds but its receipt is lost | Reconcile with the existing worker before dispatching again. |
