---
name: intake-task
description: Turn a delivery request or GitHub issue into a confirmed brief for Paseo or intake-only delivery.
---

# Intake a task

Answer informational questions in chat. For delivery requests from chat, forms or queues, use the target product repo’s GitHub issue as the task record.

1. **Find the issue.** Use the supplied issue or match its source link or stable intake ID. If asked to file it, create one issue. After an uncertain create, look it up before retrying. For drafts or restricted trackers, keep the brief in chat and note the pending filing step.
2. **Resolve decisions.** For Paseo delivery, [choose the coordinator](references/handoff.md#choose-the-coordinator) before detailed planning. Intake settles the brief and leaves consequential design choices for the joint planning session. Check the issue, matching map rows and code for prior decisions. Record reversible choices within scope and send testable uncertainties to planning. Use the [allowlist](references/skill-policy.json) for optional `pstack-never-block-on-the-human` guidance and for automation design. For money or saved data, settle how to handle unreadable values in the brief. Use the [intake interview](references/interview.md) for this or any open decision about outcome, scope or permission.
3. **Confirm the brief.** Show the selected run length, reason, model and effort for Paseo delivery. A request to plan together can start as design only. Link the issue and evidence. Name the repo, affected user, outcome, scope, acceptance check, route and permitted actions. Say that Paseo agents run without permission prompts: the parent agent allows inputs inside the permitted actions and denies the rest. For lifecycle, retry or concurrency work, name the **failure model** in the acceptance check, including the failures it covers and those outside scope. If the baseline tracks `.coffee-bean/config.json`, [pin its settings](references/repo-config.md) first. Propose commit, task-branch push and PR creation for new GitHub implementations. Honor local-only delivery.
4. **Deliver the selected route.** Wait for the requester's explicit confirmation after blocking choices are settled. An issue, label, silence or third-party comment cannot grant permission. Reuse confirmation of the same brief and reconfirm material revisions. For intake-only, return the confirmed brief. For Paseo, open the [handoff procedure](references/handoff.md) when ready to launch or retry. Dispatch once per repo, issue, confirmed scope revision and route.
