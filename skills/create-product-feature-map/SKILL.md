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

Pin the revision or working tree, including relevant uncommitted inputs. For a remote target verify its upstream tip without switching the user's checkout. With a known baseline, inspect changed entries, newly reachable features and affected consumers. Without one, reconcile the requested area against current entry points.

**Triage each mismatch.** Compare the accepted requirement or decision, the map's claim, and what happens through the supported entry point. Use a receipt for this candidate or the smallest authorized check that distinguishes the cases.

| Evidence | Worker action |
| --- | --- |
| An accepted change and the implementation agree; the map is stale or its link moved. | Report map drift. In sync mode repair only the affected rows and links. Confirm intended retirement before removing a feature. |
| The user path works; the named check cannot drive or observe it. | Report a verification gap with the broken check and a working observation. Preserve the expected outcome. Update a stale check link only if a verified replacement exists. |
| The user path violates a still-applicable requirement. | Report a product regression with expected, observed and evidence. Preserve the intended map outcome and route the finding to the coordinator. |
| Intent, build identity or behavior cannot be established. | Report the unresolved question, missing prerequisite and next check. Leave disputed claims intact. |

Review is read-only. In sync mode, independent verified map repairs can proceed alongside unresolved findings. Recheck the input tree before writing. An accurate map stays byte-identical.

**Coverage.** Routine sync covers affected flows. Only an explicit full audit covers every mapped feature and checks for missing entries. For that audit, exercise each feature through its supported entry point or cite matching live evidence for the target revision. Reuse one setup for related flows. Record unreachable or unverified features and why. Source inspection alone cannot establish live coverage.

Report the target, dirty state, feature IDs, classifications, evidence and remaining gaps. Keep dates and compared SHAs in the report.
