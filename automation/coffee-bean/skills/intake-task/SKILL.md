---
name: intake-task
description: Intake a delivery task into its target repo's GitHub Issues, grill the requester on open decisions, and hand the confirmed brief to run-paseo-workflow.
---

# Intake a task

On entry, read this skill once. Use the [role allowlist](references/skill-policy.json) for additional skills. Load `grilling` when an unanswered requester decision remains after checking the issue and repo.

Use this entry for a new delivery request. A GitHub issue is the durable task record. Chat, a form, or another queue can supply the initial request. An informational question can be answered in chat.

1. **Identify the task.** Resolve the product repo and source issue. Use the supplied issue or find its existing match by source link or stable intake ID. Before retrying a create with an unknown outcome, look it up again. When asked to file a task, create one issue in the target repo. For a chat draft or restricted tracker, keep the brief in chat and identify the pending filing step. A source message or issue label alone cannot authorize delivery.
2. **Grill the open decisions.** Use the host's `grilling` skill when available. The portable procedure is to look up facts in the issue, feature map and repo, ask the requester the next decision that changes the outcome, offer a recommended answer, and wait for it. Follow up on dependent decisions. Skip questions already answered. For automation tasks, use `design-automation-flow` to identify consequential decisions about triggers, side effects and failures.
3. **Confirm the brief.** Present the source issue, target repo, affected user and outcome, scope, acceptance check, requested route (design, implementation or review), and authorized external actions. For a new GitHub implementation task, propose the [reviewed PR route](references/review-to-pr.md), including commit, branch push and PR creation in the brief. Respect an existing local-only brief. Ask the requester to confirm that brief. An existing explicit confirmation of the same scope suffices. Decisions needed to start keep intake pending. In a design brief the requester can explicitly leave a choice for the planner to evaluate. Silence, labels and third-party comments do not confirm a brief. A material scope change needs confirmation of the revision.
4. **Hand off once.** After confirmation, execute the installed `run-paseo-workflow` in the same task using the brief and its confirmation as input. This handoff is part of requesting intake for delivery. Use the issue as parent. Key the handoff by repo, issue and confirmed scope revision (including route). Reuse its run record. With concurrent deliveries, serialize by that key or atomically claim it before launch; only the owner dispatches. Reconcile a stale claim against the recorded worker before retrying. If a launch receipt is uncertain, reconcile it before dispatch. Record the run ID locally and in the issue when tracker writes are authorized. A design or review request ends with that deliverable. For a confirmed PR route, pass the reviewed PR guide and helper paths to the coordinator. Continue through the verified PR URL using the recorded authorization.

A confirmed brief fits in a few lines. Link evidence instead of copying discussion threads. If the request is explicitly intake-only, return the confirmed brief for later delivery.
