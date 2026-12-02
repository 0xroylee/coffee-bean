---
name: intake-task
description: Intake a delivery task into its target repo's GitHub Issues, grill the requester on open decisions, and hand the confirmed brief to run-paseo-workflow.
---

# Intake a task

Answer informational questions in chat. For delivery requests from chat, forms or queues, use the target product repo’s GitHub issue as the task record.

1. **Find the issue.** Use the supplied issue or match its source link or stable intake ID. If asked to file it, create one issue. After an uncertain create, look it up before retrying. For drafts or restricted trackers, keep the brief in chat and note the pending filing step.
2. **Resolve open decisions.** Check the issue, relevant feature-map rows and code first. Record reversible technical choices within scope. Send testable uncertainties to planning. Use the [skill allowlist](references/skill-policy.json) for `pstack-never-block-on-the-human` when available and `design-automation-flow` for automation work. Load `grilling` only for a requester decision affecting the outcome, scope or permission. If unavailable, ask the next such question with a recommendation and wait.
3. **Confirm the brief.** For a product repo with a tracked `.coffee-bean/config.json` at the task baseline, [resolve and pin its settings](references/repo-config.md) before confirmation. Link the issue and evidence. Name the repo, affected user, outcome, scope, acceptance check, route and authorized actions. For new GitHub implementation work, propose commit, branch push and PR creation. Honor local-only requests. Reuse the requester’s explicit confirmation of the same brief. Seek confirmation for a material revision. An issue, label, silence or third-party comment cannot authorize delivery. Resolve blocking decisions first. The requester may leave a design choice to the planner. When the work starts, stops, retries or recovers processes, locks, files or concurrent runs, the acceptance check names its **failure model**: the failures it must survive (for example a normal stop, an interrupt, one crash of the supervisor) and the ones it does not support (for example PID reuse, manual concurrent runs, defects of shared code it reuses).
4. **Hand off once.** While a required requester decision or confirmation is pending, wait for the reply and leave the handoff page unread. For intake-only, return the confirmed brief. Open the [handoff procedure](references/handoff.md) only when ready to launch or retry `run-paseo-workflow` in the same task. Dispatch once per repo, issue and confirmed scope revision, including route.
