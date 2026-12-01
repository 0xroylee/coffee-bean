---
name: design-automation-flow
description: Design an event-driven, scheduled or manually triggered automation with explicit ownership, failure handling and a dry-run acceptance scenario. Use during intake or planning when the deliverable is an automation flow.
---

# Design an automation flow

Start with the user's outcome and the system that owns the result. Inspect the target project's existing triggers, queues, checks and records. Reuse them. Ask only about choices whose answers change the behavior.

Write a short flow specification:

- **Trigger and scope.** Identify the event or schedule, eligibility filter, source of truth and stable input ID. For schedules, specify timezone and missed-run behavior.
- **Steps and effects.** Show trigger → decision → action → observed outcome. For each write or external message, identify the destination, responsible actor and authorization. Name any human decision and the state that resumes processing.
- **Duplicates and failures.** Define the deduplication key, persisted states, retry limit and terminal failure owner. For concurrent deliveries, use a conditional claim or serialize per key before the effect. On a lost receipt, reconcile the destination before retrying. Identify how the flow avoids reacting to its own updates.
- **Verification.** Give representative inputs and expected state/effect counts for success, ineligible input, duplicate delivery and partial failure. Use local fixtures or a dry run. Verify the effects a dry run actually suppresses. Record how an operator can see a failure and stop or resume the flow.

For example, an issue event can create a proposed task brief. Confirmation of that revision permits one Paseo run. A repeated event resolves the same issue and run. If launch succeeds but recording the run ID fails, recover the receipt before another launch.

During intake, use these questions to refine the brief. For a design-only handoff, the planner returns the specification, acceptance scenarios and unresolved prerequisites. For implementation, pass the confirmed specification through the ordinary build and review stages. Designing a trigger does not enable it.
