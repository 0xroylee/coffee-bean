# Plan

Read this when selecting, assigning or accepting a planner. Start with [Choose the planner](#choose-the-planner).

Use the confirmed brief as the goal and acceptance check. For automation work, pass `design-automation-flow` to the planner. For design-only, return the checked plan to the requester.

When the goal is faster product behavior or simpler implementation code, use the [module optimization plan](module-optimization.md). Give a delegated planner the reference on its host or its contents.

For changes to money or saved data, put the data rules before the implementation steps. Specify the invariant, the exact stored representation and what happens on an unreadable value. For money, give the unit, precision, rounding rule and when rounding occurs. For a calculation alone, identify the existing format or state that the result stays in memory. If there is no stored input, say so. Turn the intake decision into a check of both the visible status and the data retained after reading.

If the stored format changes, check release or deployment evidence for whether the old format reached production. Resolve an unknown deployment history before choosing the transition. For a pre-production format, use a one-time migration for data that must survive. Reset disposable staging data only with explicit authorization. Keep the application reader on the new format. For a shipped format, plan the production migration and how readers behave during the transition.

**Test the decision that could change the first plan.** Reuse existing evidence first. For a rule, a short pseudocode example and counterexample may settle the choice. If it depends on runtime behavior, use pstack’s [Prototype playbook](https://github.com/cursor/plugins/blob/eb55343ae3a4756eb49fee9367d1e870992414b4/pstack/skills/poteto-mode/playbooks/prototype.md). The read-only planner names the question and deciding observation. Assign an authorized worker a disposable workspace outside product source. Return its observation to the planner before accepting the plan. If the playbook is unavailable, an existing project check can answer the same question. Record any remaining uncertainty. A well-understood change proceeds directly.

When a product map exists (usually `docs/feature-map.md`), name the affected feature IDs, their user outcomes and any shared flow at risk. Open the relevant rows and confirm their entry points against the candidate. For a new feature propose an ID. A missing or stale map does not block planning; record the gap and continue from source.

The planner makes no repository edits. Its assignment includes the user's objective, scope, existing constraints, and a unique report path. Require a concrete plan with relevant files, assumptions, risks, acceptance criteria, any independent units with explicit ownership, and a `## Module design` section or the line `Module design: N/A — <reason>`. For each unit, name the implementation approach, its acceptance check and any open correctness question. Assess the report against the request and resolve material gaps before accepting the plan. Planner acceptance does not expand authorization.

**Define success for the requested change before splitting it into tasks.** Name who it serves, what they should be able to do, and the rule or scope limit that matters. If the goal is a product outcome such as fewer abandoned bookings, record the agreed measure, target and time window. Use the agreed outcome to recommend a technical approach and explain how to verify it. If a technical constraint changes what the user gets, bring that product choice back to intake.

When the brief covers several behaviors, make the first build assignment the smallest useful action someone can complete through the normal entry point to inform the next decision. Include every layer needed for that action in the assignment. Pair the action with its observable check. Say what can start if it passes, what needs correction and a retry if it fails, and which work can proceed either way. Rerun that check as each dependent case is added. Finish when the agreed cases pass together on the reviewed candidate. A brief with one known change and check can finish in one step.

Choose PR boundaries after identifying that first action. Several cases can share a PR. Split work that needs independent review or delivery, exceeds about 800 changed runtime lines, or spans multiple business modules. Exclude generated files, lockfiles and tests from the count. Specify each PR’s interface, dependency order and independent acceptance check. Each has its own review budget.

For each relevant case, write **starting condition and user action → expected outcome → how to check it**. Cover success and expected refusals. For a refusal, name what the user sees and which effect must be prevented. State what observation would fail the check. Where a rule has a cutoff, check both sides. See pstack’s [behavior checks](https://github.com/cursor/plugins/blob/eb55343ae3a4756eb49fee9367d1e870992414b4/pstack/skills/principle-test-behavior-not-implementation/SKILL.md).

For example, suppose the requester chose a “sold out” message when the last seat is taken. The planner can propose making the seat claim and booking one atomic operation, then check the following outcomes.

| Case | Expected outcome and check |
| --- | --- |
| A customer books one of two available seats | The customer sees one confirmed booking in their account. The event shows one seat left. |
| A customer tries to book a sold-out event | The customer sees “sold out.” Check their account for zero new bookings. |
| Two customers try to book the last seat | Exactly one customer gets a confirmed booking. The other sees “sold out.” Check both accounts and that the event shows zero seats left. |

Use `--mode plan` for Claude. For Pi/Astra, send the same read-only assignment without Claude mode flags. If the planner cannot write the report path, request the report between `=====BEGIN <KIND> REPORT <token>=====` / `=====END <KIND> REPORT <token>=====` in the final message and save it from the session.

## Module design (every plan has the section or the N/A line)

For an interface change, give the planner the installed `codebase-design` skill on its host (Pi needs a readable path). Report a missing dependency. Use the N/A line only if the task leaves module interfaces unchanged. Check each applicable design for:

- **Modules** — each module the change creates or changes, with its interface: everything a caller must know (signature, invariants, ordering, error modes).
- **Depth** — the deletion test for each new module: the complexity that would reappear across callers if it were deleted.
- **Seams** — where each interface lives. A new seam names its two adapters (for example production and test); with one adapter, the plan places no seam.
- **Lifecycle** — for a unit with a failure model, the states, transitions and invariants it keeps, drawn as a state model (pstack `statechart` when installed), and the identity that proves ownership across a crash (for example a run token stored with the resource, not a bare PID). Every supported failure maps to a transition.
- **Reuse** — the existing modules and real toolchain the change builds on. A design that asks the real toolchain beats one that re-models it (a checker that asks the real resolvers beats one that models resolution; the latter never stops producing edge cases).

Accept a plan only with the section or N/A line present and checked against the same vocabulary: a shallow module, a pass-through that fails the deletion test, a one-adapter seam, an N/A that the planned files contradict, or a failure-model unit without its state model is a material gap. Name the material gap and resolve it through the selected planning route.

## Choose the planner

Apply this choice at a new planning stage for design, implementation or a child replan. A user-selected planner goes straight to the launch gate. Honor provider, effort and billing constraints. If those constraints rule out Claude but allow only one planning route, use that route directly. Questions, status checks and review-only requests keep their own routes.

On a long run, the coordinator plans with the requester in its own session. Bring the consequential choice and its user-visible effects into that conversation. Record the agreed design, rationale, open questions and acceptance checks. Use this owner again for a replan. An explicitly requested planner or a specialist can contribute a bounded investigation. Bring the result back to the same conversation for the decision. Apply any explicit planner model or effort to the delegated work. The coordinator dispatches the first authorized build from the session where the plan was agreed.

On a short run, default to delegated planning. Send the confirmed brief, acceptance check and available specialist routes to Opus 5.5 at `medium` in Claude plan mode. Give it the normal planner assignment so it can finish in one turn.

- **Plan here.** When the approach and acceptance check are clear, Opus returns the plan in that response. A README link fix with a known destination needs only the changed paths and link check plus the usual module-design N/A line.
- **Hand off.** When a consequential design choice remains, Opus returns one allowed specialist from the role table, the specific decision it should resolve and the evidence already found. For example, competing rollout or migration designs can justify Fable, while reconciling conflicting runtime or concurrency evidence can justify Astra. Use the specialist at `high` unless effort was specified. Missing product direction goes back through intake.

The coordinator records the choice, effort and reason before dispatch. Only the coordinator launches the selected specialist through the existing gate. A handoff is pending until that planner returns an acceptable plan. On resume, reuse the recorded choice and reconcile any existing attempt. For a rejected delegated plan, give a fresh planner the selected route and the gap to resolve. If no permitted route is available, record the blocker. An unavailable default Opus route does not authorize an automatic premium fallback.
