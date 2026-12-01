---
name: create-product-feature-map
description: Create, review or sync a map of user-facing product capabilities to entry points, observable outcomes, evidence and related flows. Use it to identify which features a plan or change affects.
---

# Create a product feature map

Work in the requested product checkout. Reuse its canonical feature map, established terminology, layout and IDs. Otherwise create `docs/feature-map.md`. Link an existing technical feature index for deeper navigation.

**Create** inventories the requested product or area. **Review** reports drift without edits. **Sync** applies verified map changes. A lookup for planning reads only the matching rows and follows their evidence. The `feature-map-sync` worker handles reviews and syncs.

## Write one row per user outcome

Group by user journey when helpful. Give each feature a stable, readable ID such as `game.give-up`. Keep the ID across wording and implementation renames. Use the product's language.

| ID | Actor and action | Observable result | Entry point | Evidence or check | Related IDs |
| --- | --- | --- | --- | --- | --- |

For example, a player can give up from the game toolbar and reach the result screen. Link the actual toolbar handler and the check for that transition. Add a related ID only when you can explain the relationship, such as “shares the toolbar” or “opens the result screen.” Validate relative links from the map and verify that symbols or commands exist. Distinguish source inspection from a passing test.

Start at user-reachable routes, commands or workflows. Trace each action to its implementation and evidence. Use the repo's CodeGraph index for relationships when available. Open more files for a named uncertainty. Keep roadmap items separate and label gaps, flags and partial coverage. Split a large map by journey behind a short index.

## Review and sync

1. Identify the target tree: requested ref or current checkout, including relevant staged, unstaged and untracked changes. For latest remote behavior, verify the requested upstream tip and inspect that revision without switching the user's checkout. Report any inability to verify freshness.
2. With a reliable baseline, follow added, renamed and deleted entry points, changed outcomes/checks, and consumers of changed shared contracts. Check for new features absent from the map. If the baseline is unknown, reconcile the requested surface against today's entry points; state the coverage.
3. Return the target revision and scope, added/changed/removed feature IDs, decisive evidence and gaps. In sync mode edit only the map and its owned journey pages. Preserve unrelated edits. Confirm a removal against current behavior. Recheck links, related IDs and the input tree before finishing. If the inputs changed, re-evaluate the affected rows.
4. An accurate map stays byte-identical. Record review dates and compared SHAs in the worker report. Leave ambiguous intent as a question rather than changing a product requirement.
