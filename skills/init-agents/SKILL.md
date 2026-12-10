---
name: init-agents
description: Initialize or refresh a repository’s instruction files on explicit request.
---

# Initialize repository instructions

Create or refresh the target repo's instruction files so every agent host starts from the same short guide. Execute historical backfills or invariant audits only when requested.

## Ground the guide

Start with the existing instructions and working diff. Verify claims about commands against the manifest or CI, and claims about behavior against the relevant production path, test or historical fix. Use the repo's terms. Extend the section that owns a rule or link its canonical source. Preserve the author's wording and resolve conflicts with stricter local policy.

## Lay out the instruction files

The root `AGENTS.md` loads in every session, so keep it short. Index longer docs in a table of doc and what it covers, and leave their content in place. Include the product feature map when the repo has one, and tell agents to look up the matching row with `rg` rather than read the whole map. Add a small `AGENTS.md` beside code only for a verified, non-obvious rule about that code. Claude Code loads `CLAUDE.md` alone, so beside each `AGENTS.md` add a `CLAUDE.md` whose only line is `@AGENTS.md`. Where a `CLAUDE.md` already has its own instructions, keep them and add the import.

## Put these six practices in the guide or a linked policy

1. **Deliver small changes.** Define the observable acceptance condition. Implement the shortest production path, run focused checks, then required release checks. Reserve design work for consequential choices. Treat 100× faster as a delivery goal. Claim a speedup only against a measured baseline.
2. **Reuse the owner.** Trace callers before adding a function, component, variant, fixture or token. Extend the canonical implementation when it preserves legacy inputs, failure behavior and caller contracts.
3. **Turn fixes into executable properties.** For each identified historical bug, keep the original failing case and generalize the expected behavior over meaningful inputs or action sequences. Use deterministic data or a reproducible seed. Cite existing coverage when it proves the property.
4. **Start with e2e.** Exercise the supported entry point. Use the narrowest permitted alternative only when e2e cannot observe or reproduce the failure. Explain the gap and respect local test policy.
5. **Test implicit invariants.** Trace validators, state, persistence, retries and concurrency. State each property's domain, assumptions and observable consequence. Seek a formal proof or the smallest counterexample. Preserve confirmed defects as executable regressions. Distinguish a proof tied to the implementation from bounded testing. Report unresolved claims.
6. **Load context on demand.** Keep always-loaded instructions short. Read an indexed doc when the task needs it. Put a rule for one area in the `AGENTS.md` beside that code. Use `rg` for literals and direct reads for known files.

Ground these rules with one worked property when evidence permits. On repeat runs update stale facts and preserve equivalent instructions.

## When an audit is requested

For a historical backfill, enumerate the available range, linked issues and regressions. Follow renames and fixes with non-obvious titles. Group duplicates by failure. For every confirmed bug, write any missing executable property and run it on the current revision and, where feasible, on the faulty version in isolation. Record each result or specific coverage gap and unavailable sources.

For an invariant audit, cover the requested modules and classify each property as proved, checked within stated bounds, disproved by a counterexample, or unresolved. For proofs, give the model, assumptions, method and implementation correspondence.

Verify all six practices are discoverable even in small repos. Check paths, commands and the final diff. Report each instruction file written and the checks actually performed.
