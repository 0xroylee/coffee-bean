---
name: init-agents
description: Initialize or refresh a repository's AGENTS.md with its actual delivery, reuse, regression, invariant and CodeGraph practices. Use when explicitly asked to set up repository instructions.
---

# Initialize repository instructions

Create or refresh the target repo's root `AGENTS.md` and initialize its local CodeGraph index. Execute historical backfills or invariant audits only when requested.

## Ground the guide

Inspect the working diff, existing root and nested guides, contributor/design docs, manifests, CI, one production path with its tests, and one historical fix. Use the repo's names, entry points and commands. Extend the section that owns a rule or link its canonical source. Preserve the author's wording and stricter local policy. Resolve material conflicts before weakening a constraint.

## Set up CodeGraph

Run `codegraph status --json` at the target root. Initialize an unindexed repo with `codegraph init --yes <root>`, or run `codegraph sync` for pending changes on a healthy index. Recheck the project path and indexed files. Query a known symbol when supported. Distinguish an empty repo, unsupported source and indexing failure.

Respect the repo's index policy. If `.codegraph/` is untracked and visible, add `/.codegraph/` once to the local exclude file located by `git rev-parse --git-path info/exclude`. If Git metadata is protected, report the visible index and exact exclude path. If CodeGraph is unavailable, finish the guide with native search.

## Put these six practices in the guide or a linked policy

1. **Deliver small changes.** Define the observable acceptance condition. Implement the shortest production path, run focused checks, then required release checks. Reserve design work for consequential choices. Treat 100× faster as a delivery goal. Claim a speedup only against a measured baseline.
2. **Reuse the owner.** Trace callers before adding a function, component, variant, fixture or token. Extend the canonical implementation when it preserves legacy inputs, failure behavior and caller contracts.
3. **Turn fixes into executable properties.** For each identified historical bug, keep the original failing case and generalize the expected behavior over meaningful inputs or action sequences. Use deterministic data or a reproducible seed. Cite existing coverage when it proves the property.
4. **Start with e2e.** Exercise the supported entry point. Use the narrowest permitted alternative only when e2e cannot observe or reproduce the failure. Explain the gap and respect local test policy.
5. **Test implicit invariants.** Trace validators, state, persistence, retries and concurrency. State each property's domain, assumptions and observable consequence. Seek a formal proof or the smallest counterexample. Preserve confirmed defects as executable regressions. Distinguish a proof tied to the implementation from bounded testing. Report unresolved claims.
6. **Use the index selectively.** Use CodeGraph for definitions, callers, dependencies and impact, `rg` for literals, and direct reads for known files. Document the native fallback and actual index status.

Ground these rules with one worked property when evidence permits. On repeat runs update stale facts and preserve equivalent instructions.

## When an audit is requested

For a historical backfill, enumerate the available range, linked issues and regressions. Follow renames and fixes with non-obvious titles. Group duplicates by failure. For every confirmed bug, write any missing executable property and run it on the current revision and, where feasible, on the faulty version in isolation. Record each result or specific coverage gap and unavailable sources.

For an invariant audit, cover the requested modules and classify each property as proved, checked within stated bounds, disproved by a counterexample, or unresolved. For proofs, give the model, assumptions, method and implementation correspondence.

Verify all six practices are discoverable even in small repos. Check paths, commands and the final diff. Report the guide path, index status and checks actually performed.
