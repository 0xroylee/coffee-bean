# Route settings

Routes layer defaults, host, repository and task, in that order. Each field records its source. Set provider and model together. Effort accepts `low`, `medium`, `high`, `xhigh`, `max`, or `none`. A provider change clears inherited mode and fast. The coordinator remains on Claude and does not support a fast setting (#74).

The optional host file is `$XDG_CONFIG_HOME/coffee-bean/routes.json`, or `~/.config/coffee-bean/routes.json` when unset. For example:

```json
{"schemaVersion":1,"roles":{"review":{"effort":"xhigh"}}}
```

The host, repository and task layers do not set `grill`. The Lark grill uses its configured model, or the default grill route when no model is configured.

Run `bean route ls --json` to inspect effective routes, or add `--check` to query local Paseo. Supply `--repo`, `--base`, and `--task` as needed. Pin the confirmed table with `routes.mjs pin --repo "$product_repo" --base "$baseline_sha" --task "$task_settings" --out "$run_dir/routes.json"`. Resume with `bean route ls --pin "$run_dir/routes.json" --check --json`. A different pin at the same path fails.

## Verify a launched route

After READY, run `bean route verify --agent <id> --token <token> --pin <routes.json> --role <role> --json`. For an unpinned route, use `--provider`, `--model`, `--effort` and optional `--mode` and `--fast` instead. Exit 0 means match, 4 mismatch, 2 evidence unavailable, and 1 invalid options or configuration. Verification does not read host routes.
