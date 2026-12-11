# Per-repo settings

Commit `.coffee-bean/config.json` at the root of a product repo. The fixed Coffee Bean flow accepts the fields in the [v1 schema](repo-config.schema.json). A repo without the file uses the ordinary confirmed brief and role defaults.

```json
{
  "schemaVersion": 1,
  "requiredChecks": ["unit-tests", "cli-compatibility"],
  "models": {
    "build": {"model": "gpt-6.1-terra", "effort": "high"},
    "review": {"model": "openai-codex/gpt-6.2-sol", "effort": "high"}
  }
}
```

1. Select the task baseline. Map each required check ID to a project check from the repo's scripts, CI or confirmed test plan. IDs label receipts. If an ID has no known check, record the evidence gap. Model and effort may be set independently for `coordinator`, `plan`, `build` and `review`. Match them to an authorized provider route. An unavailable model or effort needs resolution before launching that role.
2. Save the task-specific checks and any explicit role choices outside the checkout, for example `{"requiredChecks":["docs-links"],"models":{"build":{"effort":"high"}}}`. Supply `[]` when the brief adds zero checks. Intake adds repo and task checks once per ID. Task model and effort fields take precedence individually. Missing fields use the normal workflow selection. The confirmed brief governs tools, billing and publication.
3. Pin the result in the run's existing state directory under a path unique to the scope revision. Show the effective checks and role overrides when confirming the brief. Use the same baseline and task input for a repeated delivery. A differing pin at that path stops the retry.

```sh
node "$intake_skill/scripts/repo-config.mjs" --repo "$product_repo" --base "$baseline_sha" \
  --task "$task_settings" --out "$run_dir/required-checks.json"
```

The same command accepts `bun` in place of `node`. Omit `--out` to preview. The helper reads the committed Git blob and records its ID, the baseline, the combined checks and model overrides. Store the pin with the handoff. Resume using those saved bytes even if the product config changes. If the pin is lost, recover it from the confirmed baseline and original brief. Reverting a config change in Git applies to runs based on the revert.

## Explicit routes (v2)

A v2 config uses [the v2 schema](repo-config.v2.schema.json) and `routes` in place of `models`:

```json
{"schemaVersion":2,"routes":{"build":{"provider":"opencode","model":"opencode-go/deepseek-v4-pro","effort":"high"}}}
```

Set provider and model together. Effort, mode and fast can each be set alone. The `grill` role is not a repository or task setting. See [routes](routes.md) for host settings, precedence and route pins.
