# Reconcile a product feature map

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
