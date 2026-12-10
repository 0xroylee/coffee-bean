# Per-repo settings

Commit `.coffee-bean/config.json` at the root of a product repo. The fixed Coffee Bean flow accepts the fields in the [v1 schema](repo-config.schema.json). A repo without the file uses the ordinary confirmed brief and role defaults.

## Choose a project preset

From the product checkout, run `bean onboard`. Review the roles, press `e` to edit one, and press Enter to save and open the Board. Esc cancels. In scripts, pass `--preset mixed`, `claude`, `codex`, or `pi`. Onboarding preserves existing checks, other role overrides, and the project's `.coffee-bean/blueprint.yaml`. Commit `.coffee-bean/config.json` to activate settings at a managed baseline. Use `bean blueprint show` to preview the working-tree roles and backend compatibility.

| Preset | Coordinator | Plan | Build and fix | Independent review |
| --- | --- | --- | --- | --- |
| `mixed` | Claude Sonnet 5.5 or Opus 5.5, by run length | Claude Opus 5.5 | Codex GPT-6.1 Terra, or GPT-6 Luna for a mechanical edit | Codex GPT-6.2 Sol, or GPT-6.2 Astra for consequential reviews |
| `claude` | Sonnet 5.5 | Opus 5.5 | Sonnet 5.5 | Opus 5.5 |
| `codex` | GPT-6.2 Sol | GPT-6.2 Sol | GPT-6.1 Terra | GPT-6.2 Sol |
| `pi` | GPT-6.2 Sol | GPT-6.1 Sol | GPT-6 Luna | GPT-6.2 Sol |

Presets start at high effort. Mixed uses the existing role rules for planning effort and review scope. The Pi preset uses `openai-codex`. A selected preset applies to eligible roles without requiring delegation. Task fields override project fields, which override the preset. Set `harness`, `provider`, `model` and `effort` together when changing a role to a different provider and model. The confirmed brief governs billing and permissions.

Intake saves the resolved roles under `routes` in the configuration pin. Send that same file with the confirmed brief. When a pin contains `routes`, pass it to [managed dispatch](handoff.md#claim-a-managed-coordinator). For `bean job start`, a committed preset's build route applies to the selected local backend. Herdr accepts Pi jobs. Lark delivery requires a Claude coordinator. Its stock independent reviewer uses Codex. A provider-qualified review model pinned by a legacy configuration continues to select Pi. A preset change applies at the next baseline. Continue a saved job with its existing ID and pinned route.

The terminal [blueprint YAML](../../../lark/README.md#edit-the-blueprint) controls display. The project preset supplies the execution settings.


```json
{
  "schemaVersion": 1,
  "requiredChecks": ["unit-tests", "cli-compatibility"],
  "models": {
    "build": {"model": "gpt-6.1-terra", "effort": "high"},
    "review": {"model": "gpt-6.2-sol", "effort": "high"}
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

The same command accepts `bun` in place of `node`. Omit `--out` to preview. The helper records the committed Git blob, baseline, combined checks and role settings. Store the pin with the handoff. Resume using those saved bytes even if the product config changes. If the pin is lost, recover it from the confirmed baseline and original brief. Reverting a config change in Git applies to runs based on the revert.
