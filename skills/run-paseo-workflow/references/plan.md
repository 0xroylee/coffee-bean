# Plan

Read this when selecting, assigning or accepting a planner. Start with [Choose the planner](#choose-the-planner).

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

## Choose the planner

Apply this choice at a new planning stage for design, implementation or a child replan. A user-selected planner goes straight to the launch gate. Honor provider, effort and billing constraints. If those constraints rule out Claude but allow only one planning route, use that route directly. Questions, status checks and review-only requests keep their own routes.

By default send the confirmed brief, acceptance check and available specialist routes to Opus 5.5 at `medium` in Claude plan mode. Give it the normal planner assignment so it can finish in one turn.

- **Plan here.** When the approach and acceptance check are clear, Opus returns the plan in that response. A README link fix with a known destination needs only the changed paths and link check plus the usual module-design N/A line.
- **Hand off.** When a consequential design choice remains, Opus returns one allowed specialist from the role table, the specific decision it should resolve and the evidence already found. For example, competing rollout or migration designs can justify Fable, while reconciling conflicting runtime or concurrency evidence can justify Astra. Use the specialist at `high` unless effort was specified. Missing product direction goes back through intake.

The coordinator records the choice, effort and reason before dispatch. Only the coordinator launches the selected specialist through the existing gate. A handoff is pending until that planner returns an acceptable plan. On resume, reuse the recorded choice and reconcile any existing attempt. A rejected plan goes to a fresh planner on the selected route with the gap named. If no permitted route is available, record the blocker. An unavailable default Opus route does not authorize an automatic premium fallback.
