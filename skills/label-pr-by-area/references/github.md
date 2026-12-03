# Inspect and label a GitHub PR

Use the base repository and the PR number from its URL. Inspect the target head, complete file list and existing names. These commands read GitHub data.

```sh
gh api "repos/$repo/pulls/$number" --jq '{url: .html_url, base: .base.sha, head: .head.sha, files: .changed_files, labels: [.labels[].name]}'
gh api --paginate "repos/$repo/pulls/$number/files?per_page=100" --jq '.[] | {filename, previous_filename, status, patch}'
gh api --paginate "repos/$repo/labels?per_page=100" --jq '.[] | {name, description}'
```

If patches are omitted or the number of files differs from `changed_files`, inspect the exact commits in a checkout with `git diff --find-renames "$base...$head"`. Recheck the PR head after gathering evidence. Consult any labeler mappings and module boundaries in the base repo. Inspect new features introduced by the candidate at its pinned head.

Give the helper one shell argument per selected name. The default previews the operation. With `--apply` it adds existing labels and reports missing definitions as pending. Add `--create-missing` together with `--apply` for authorized creation. Inspect the proposal before using new names.

```sh
node "$skill_dir/scripts/label-pr.mjs" "$repo" "$number" "$head" 'module:payments' 'feature:order.refund'
node "$skill_dir/scripts/label-pr.mjs" --apply "$repo" "$number" "$head" 'module:payments' 'feature:order.refund'
```

The result lists labels already present or verified, additions, and missing definitions. The helper uses GitHub's additive endpoint. If a response is lost or another writer creates a label, rerun against the same head to read back the current state. An unavailable repo, denied write or changed head leaves labeling pending. Preserve the verified PR URL for a later retry.
