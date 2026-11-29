---
name: init-agents
description: Initialize or refresh a repository's AGENTS.md with its actual delivery, reuse, regression, invariant and CodeGraph practices. Use when explicitly asked to set up repository instructions.
---

# Initialize repository instructions

Work in the requested repository. Create or update its root `AGENTS.md` and initialize its local CodeGraph index. A request for instructions describes the team's ongoing practices. When the user also requests a historical backfill or invariant audit, execute it using the rules below.

## Inspect the repository

Read the existing root and applicable nested guides, contributor and design docs, manifests, CI commands and a representative production path with its tests. Check the working diff before editing. Inspect a historical fix to ground the guide in a real example. Identify the repository's own names for functions, component variants, state transitions and supported inputs.

Preserve the author's wording and stricter local rules. Extend the section that already owns each practice. Link the canonical instructions for commands or conventions. On a second run, update stale facts and leave equivalent instructions alone. Clarify a material conflict instead of weakening an established constraint.

## Set up CodeGraph

1. Resolve the target root and run `codegraph status --json` there. When the CLI is available and the project is uninitialized, run `codegraph init --yes <root>` on that repository. Sync a healthy existing index with `codegraph sync` when changes are pending.
2. Recheck status. Confirm the reported project path and indexed files. Query a known production symbol when the repository has supported source. Treat empty repositories, unsupported languages and failed indexing as distinct outcomes.
3. Keep generated index data local. In Git, check whether `.codegraph/` is ignored or tracked. If it is untracked and visible, add an anchored `/.codegraph/` entry once to the local exclude file located via `git rev-parse --git-path info/exclude`. Respect an existing repository policy for the index. If the execution environment protects Git metadata, report that the index is visible to Git and identify the exact local exclude path.
4. In the guide, use CodeGraph for definitions, callers, dependencies and impact. Prefer `rg` for literal text and direct reads for known files. If CodeGraph is unavailable, finish the guide with the native-search fallback and report the actual setup result.

## Write the engineering rules

Adapt these practices to the repository. Include concrete entry points, checks and one worked property where evidence permits.

- **Ship small, verified changes.** Start with an observable acceptance condition and the shortest production path that satisfies it. Run focused checks while iterating, then the repository's required release checks. Reserve design work for decisions that affect correctness, compatibility or multiple owners. Treat “100× faster” as a delivery goal. Claim a speedup only with a measured baseline.
- **Reuse working behavior.** Trace existing callers and look for a canonical function, component, variant, token or fixture before adding one. Reuse or extend it when its contract fits. Check existing callers, legacy inputs and failure behavior before changing that contract. Follow the naming and patterns from the owning module.
- **Turn fixed bugs into regression properties.** For each confirmed fix, identify the user-visible failure, the conditions that caused it and the general property that should hold across relevant inputs or action sequences. Preserve the original failing case. Exercise meaningful variations with deterministic data or a reproducible seed. Link existing coverage when it already checks the property.
- **Use e2e first.** Exercise the real user or supported system entry point. Put a property inside the e2e scenario where practical. Before adding a lower-level test, explain which failure e2e cannot observe or reproduce and use the narrowest level permitted by the repository. If the repository prohibits unit tests, use an allowed integration, replay, fixture or e2e seam, or report the coverage gap.
- **Investigate implicit invariants.** Trace state transitions, validators, persistence, retries and concurrent actions. For each inferred rule, state its assumptions, input domain and observable consequence. Look for the smallest violating sequence. Preserve a reproducible counterexample as a regression when it is a defect. For a formal proof, name the model, the property, the assumptions and the proof method, and relate the model to the implementation. Distinguish a proof from an exhaustive check over a bounded domain or a passing test run. Record unresolved claims.

## Backfill and verification

For an explicit historical backfill, enumerate the available history, linked issues and regressions. Include fixes whose commit titles lack a “fix” prefix. Follow renames and related changes. For each confirmed bug, write the missing property at the permitted test level and run it on the current revision. Where feasible, verify that it fails on the faulty revision in an isolated checkout. Group duplicate fixes by failure and account for each identified bug with its property, test and result, or a specific coverage gap. State the history range and unavailable sources. Never report complete historical coverage from a sample.

For an explicit invariant audit, cover the requested modules systematically. Report each property as proved under named assumptions, bounded-checked with its limits, disproved with a counterexample, or unresolved. Use existing proof or testing tools when they fit.

Before finishing, locate these six instructions in the resulting `AGENTS.md` or a referenced policy. Add a concise rule for any missing item, including in small repositories:

1. Trace every identified historical fix to a generalized regression property and executable coverage.
2. Seek a formal proof or concrete counterexample for each implicit invariant; report assumptions, bounds and unresolved cases.
3. Prefer e2e and use only the fallback the local test policy permits.
4. Ship the smallest verified slice using fast feedback and the required final checks.
5. Reuse the owning function, variant and coding patterns while preserving caller contracts.
6. Initialize and verify CodeGraph, use it for relationships and fall back to native search.

Read the resulting guide as a new contributor. Verify paths and commands against the repo, check for duplicate or contradictory guidance, and review the diff for unrelated changes. Report the guide path, CodeGraph status and any tests, proofs or backfill actually completed.
