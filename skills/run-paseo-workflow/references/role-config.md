# Role configuration

A host may map each role to another provider and model through one optional file. Without that file the defaults in [Roles](../SKILL.md#roles) apply unchanged, so this workflow assumes no particular provider. The file names routes only; credentials stay where they are today.

## Where the file lives

Read `${XDG_CONFIG_HOME:-$HOME/.config}/skill-mono/roles.json`. If `HOME` is unset, ask the user for the path and record it in the run record.

Keep the file outside the checkout. It is host state, so it stays out of version control, and a per-repository file is rejected because it would commit one machine's routes into product repos.

## Schema

| Field | Required | Meaning |
| --- | --- | --- |
| `roleRoutes` | yes | Object keyed by stable role keys. |
| `provider` | yes | Paseo provider passed to `--provider`. |
| `model` | yes | Exact model string passed to `--model`. For Pi use the full `<provider>/<model>` form from the route table. |
| `effort` | no | Baseline thinking level. Absent means the role's documented default effort; the conditional escalation rules still apply. |
| `speed` | no | `fast` or `standard`. Absent means the role's documented default speed. |

The role keys are the `Key` column of [Roles](../SKILL.md#roles): `coordinator`, `planning-entry`, `specialist-planner`, `build`, `mechanical-edit` and `review`. Keep one entry per role and one key per role. Where the route table names a conditional alternate, the configured entry replaces the whole set; record that the alternate no longer applies.

## Discovery and precedence

Resolve every role once at kickoff, from highest precedence first:

1. An explicit route the user names in the confirmed brief or a later instruction.
2. The role's entry in the configuration file.
3. The default in [Roles](../SKILL.md#roles).

Unlisted roles keep their defaults; partial configuration is normal. Keep the resolved route fixed for the run. When the user changes a route, record the change and its reason, as for an effort change.

## Apply the routes

Use the resolved values wherever a route is launched:

- The coordinator launch in [kickoff](kickoff.md) takes the resolved coordinator provider, model and effort.
- Worker launches in [launch gate](launch-gate.md) take the resolved route for the role in place of the example placeholders.
- Pass `--mode plan` only for a Claude planning route. A Pi route needs no Claude mode.
- Enable Fast only when the resolved speed is `fast`, and verify it on the worker turn.

The reused-invoker self-check keeps its own session rule and does not compare against the coordinator's resolved route: it matches the record that issued its own command and stops on its own condition, so a hardcoded `claude-sonnet-5-5` there is not an override of this file.

## Invalid entries

Stop before the first launch and report the file path and the exact defect when the file has any of:

- malformed JSON;
- an unknown role key;
- a missing `provider` or `model`;
- an unknown field.

Do not fall back silently. A deployer who wrote a route expects it to apply, and a silent default could bill the wrong route.

## Record and verify

In the run record, write the role key, provider, model, effort, speed and source for each role. Source is `configuration` for a role taken from the file and `default` for a role taken from the route table.

[Launch gate](launch-gate.md) verifies the resolved route from runtime evidence exactly as it verifies a default route. The source changes no check, and a mismatch stops the assignment.

## Example

One deployment with a single provider pool and alias model names, so every role shares a provider. This is one host's configuration, not a default.

```json
{
  "roleRoutes": {
    "coordinator": {"provider": "pi", "model": "openai-codex/coordinator"},
    "planning-entry": {"provider": "pi", "model": "openai-codex/planner"},
    "specialist-planner": {"provider": "pi", "model": "openai-codex/planner-deep", "effort": "high"},
    "build": {"provider": "pi", "model": "openai-codex/builder", "speed": "standard"},
    "mechanical-edit": {"provider": "pi", "model": "openai-codex/builder-lite"},
    "review": {"provider": "pi", "model": "openai-codex/reviewer", "effort": "xhigh"}
  }
}
```
