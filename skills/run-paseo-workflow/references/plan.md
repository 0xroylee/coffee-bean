# Plan

Read this when writing a planner assignment or accepting a plan.

Use the confirmed brief as the goal and acceptance check. For automation work, pass `design-automation-flow` to the planner. For design-only, return the checked plan to the requester.

**Test the decision that could change the first plan.** Reuse existing evidence first. For a rule, a short pseudocode example and counterexample may settle the choice. If it depends on runtime behavior, use pstack’s [Prototype playbook](https://github.com/cursor/plugins/blob/eb55343ae3a4756eb49fee9367d1e870992414b4/pstack/skills/poteto-mode/playbooks/prototype.md). The read-only planner names the question and deciding observation. Assign an authorized worker a disposable workspace outside product source. Return its observation to the planner before accepting the plan. If the playbook is unavailable, an existing project check can answer the same question. Record any remaining uncertainty. A well-understood change proceeds directly.

When a product map exists (usually `docs/feature-map.md`), name the affected feature IDs, their user outcomes and any shared flow at risk. Open the relevant rows and confirm their entry points against the candidate. For a new feature propose an ID. A missing or stale map does not block planning; record the gap and continue from source.

The planner makes no repository edits. Its assignment includes the user's objective, scope, existing constraints, and a unique report path. Require a concrete plan with relevant files, assumptions, risks, acceptance criteria, any independent units with explicit ownership, and a `## Module design` section or the line `Module design: N/A — <reason>`. For each unit, name the implementation approach, its acceptance check and any open correctness question. Assess the report against the request and resolve material gaps before accepting the plan. Planner acceptance does not expand authorization.

Use `--mode plan` for Claude. For Pi/Astra, send the same read-only assignment without Claude mode flags. If the planner cannot write the report path, request the report between `=====BEGIN <KIND> REPORT <token>=====` / `=====END <KIND> REPORT <token>=====` in the final message and save it from the session.

## Module design (every plan has the section or the N/A line)

For an interface change, give the planner the installed `codebase-design` skill on its host (Pi needs a readable path). Report a missing dependency. Use the N/A line only if the task leaves module interfaces unchanged. Check each applicable design for:

- **Modules** — each module the change creates or changes, with its interface: everything a caller must know (signature, invariants, ordering, error modes).
- **Depth** — the deletion test for each new module: the complexity that would reappear across callers if it were deleted.
- **Seams** — where each interface lives. A new seam names its two adapters (for example production and test); with one adapter, the plan places no seam.
- **Reuse** — the existing modules and real toolchain the change builds on. A design that asks the real toolchain beats one that re-models it (a checker that asks the real resolvers beats one that models resolution; the latter never stops producing edge cases).

Accept a plan only with the section or N/A line present and checked against the same vocabulary: a shallow module, a pass-through that fails the deletion test, a one-adapter seam, or an N/A that the planned files contradict is a material gap. Send a plan with a material gap to a fresh planner with the gap named.
