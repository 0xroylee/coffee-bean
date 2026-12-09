---
name: create-product-feature-map
description: Create, look up, review or sync a product feature map linking user outcomes to entry points and checks.
---

# Create a product feature map

Work in the requested product checkout. Reuse its canonical map, terminology, layout and IDs. For a creation request with no existing map, write `docs/feature-map.md` and link any technical feature index.

**Create** inventories the requested product or area. **Review** reports drift without edits. **Sync** applies verified map changes. A lookup for planning reads only the matching rows and follows their evidence. For a delegated review or sync, the `feature-map-sync` worker uses the same evidence rules.

## Write one row per user outcome

Group by user journey when helpful. Give each feature a stable, readable ID such as `game.give-up`. Keep the ID across wording and implementation renames. Use the product's language.

| ID | Actor and action | Observable result | Entry point | Evidence or check | Related IDs |
| --- | --- | --- | --- | --- | --- |

For example, a player can give up from the game toolbar and reach the result screen. Link the actual toolbar handler and the check for that transition. Add a related ID only when you can explain the relationship, such as “shares the toolbar” or “opens the result screen.” Validate relative links from the map and verify that symbols or commands exist. Distinguish source inspection from a passing test.

Start at user-reachable routes, commands or workflows. Trace each action to its implementation and evidence. Use the repo's CodeGraph index for relationships when available. Open more files for a named uncertainty. Keep roadmap items separate and label gaps, flags and partial coverage. Split a large map by journey behind a short index.

## Review and sync

For a review, sync or explicit full audit, follow the [mismatch triage and coverage rules](references/reconcile.md). Review returns findings. Sync changes only verified drift in the assigned map.
