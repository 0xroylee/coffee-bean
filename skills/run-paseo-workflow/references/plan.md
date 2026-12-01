# Plan

Read this when writing a planner assignment or accepting a plan.

Use the confirmed intake brief as the goal and acceptance check. For automation design or implementation, give the planner the installed `design-automation-flow` skill and require its trigger, effects, recovery and verification scenarios. On a design-only request, the coordinator checks the plan against the brief and returns it to the requester.

When a product map exists (usually `docs/feature-map.md`), name the affected feature IDs, their user outcomes and any shared flow at risk. Open the relevant rows and confirm their entry points against the candidate. For a new feature propose an ID. A missing or stale map does not block planning; record the gap and continue from source.

The planner makes no repository edits. Its assignment includes the user's objective, scope, existing constraints, and a unique report path. Require a concrete plan with relevant files, assumptions, risks, acceptance criteria, any independent units with explicit ownership, and a `## Module design` section or the line `Module design: N/A — <reason>`. For each unit, name the implementation approach, its acceptance check and any open correctness question. Assess the report against the request and resolve material gaps before accepting the plan. Planner acceptance does not expand authorization.

Use `--mode plan` for Claude. For Pi/Astra, send the same read-only assignment without Claude mode flags. If the planner cannot write the report path, request the report between `=====BEGIN <KIND> REPORT <token>=====` / `=====END <KIND> REPORT <token>=====` in the final message and save it from the session.

## Module design (every plan has the section or the N/A line)

The planner assignment names the `codebase-design` skill when the change creates or changes a module interface, and tells the planner to resolve it on its own host (`~/.claude/skills/codebase-design/SKILL.md` in Claude Code, `~/.codex/skills/codebase-design/SKILL.md` in Codex; give a Pi planner that file path). If the skill is missing, the planner reports the gap and does not skip it silently. For a copy edit, a style change, a config-value change or a fix inside one function body, the assignment does not name the skill and the planner records `Module design: N/A — <reason>`. For a confirmed interface change, require a `## Module design` section with:

- **Modules** — each module the change creates or changes, with its interface: everything a caller must know (signature, invariants, ordering, error modes).
- **Depth** — the deletion test for each new module: the complexity that would reappear across callers if it were deleted.
- **Seams** — where each interface lives. A new seam names its two adapters (for example production and test); with one adapter, the plan places no seam.
- **Reuse** — the existing modules and real toolchain the change builds on. A design that asks the real toolchain beats one that re-models it (a checker that asks the real resolvers beats one that models resolution; the latter never stops producing edge cases).

A change that creates or changes no module interface (copy, styles, config values, a fix inside one function body) writes `Module design: N/A — <reason>`.

Accept a plan only with the section or N/A line present and checked against the same vocabulary: a shallow module, a pass-through that fails the deletion test, a one-adapter seam, or an N/A that the planned files contradict is a material gap. Send a plan with a material gap to a fresh planner with the gap named.
