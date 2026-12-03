---
name: label-pr-by-area
description: Suggest or apply GitHub pull request labels for the code modules and product features changed by its diff.
---

# Label a pull request by area

Identify the PR in its base repository, including for forks. Record its head SHA and read the changed files, including previous paths for renames. Inspect the relevant hunks. A PR title or a list of feature names in its description is insufficient evidence.

## Select the labels

- Read the base repository's labeling rules, existing labels and configured path mappings. Reuse their exact spelling. Follow the repo’s package boundaries, service manifests or directory ownership to identify modules.
- Trace a changed behavior to its feature-map ID or documented user-facing name. A test or documentation change can identify its owning feature. A shared dependency or a passing mention alone does not establish that every consumer changed.
- Choose the smallest set that explains the diff. Record one changed path or hunk per label. For an unmapped file, inspect its callers or owning documentation. Leave an uncertain area unclassified and say why.
- Where the project has no convention, propose `module:<name>` for an owned component and `feature:<id>` for a changed capability. For example, a refund rule under the payments service could support both `module:payments` and `feature:order.refund`. Updating a shared test runner alone would not support the refund label.

## Deliver

For suggestions or a pre-PR plan, return the label names and their evidence. For an apply request or a repo that requires labeling at publication, use the [GitHub commands and additive helper](references/github.md). Create missing repository labels when the request or base repo authorizes their creation. Preserve labels already on the PR.

Report the PR URL and head, labels verified on it, and any proposed labels still pending. If the head changed, inspect the new diff before applying further labels. A request to review code, edit a feature map or classify an issue alone uses its own workflow.
