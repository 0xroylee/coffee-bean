# skill-mono

Roy's collection of agent skills. Each directory under `skills/` contains a `SKILL.md` entry point.

Find an outcome, its entry point and related flows in the [product feature map](docs/feature-map.md).

| Skill | Purpose |
| --- | --- |
| [intake-task](skills/intake-task/SKILL.md) | Intake a target repo's issue, clarify decisions and hand off the confirmed brief. |
| [design-automation-flow](skills/design-automation-flow/SKILL.md) | Specify an automation's trigger, effects, recovery and acceptance scenarios. |
| [bug-faq](skills/bug-faq/SKILL.md) | Look up a recurring symptom or document a confirmed bug, its fix and prevention. See the [repo FAQ](docs/bug-faq.md). |
| [create-product-feature-map](skills/create-product-feature-map/SKILL.md) | Create or maintain a planner-readable map of user actions, outcomes and checks. |
| [init-agents](skills/init-agents/SKILL.md) | Initialize or refresh a repository guide and its local CodeGraph index. |
| [run-paseo-workflow](skills/run-paseo-workflow/SKILL.md) | Coordinate planning, Fast development, independent review and replanning in Paseo. |
| [pr-review-with-screenshots](skills/pr-review-with-screenshots/SKILL.md) | Review shipped UI or prototypes against screenshots of the frozen candidate. |

Keep the skills in sibling directories when installing them together. The planner uses the separately installed `codebase-design` skill when a change creates or alters a module interface.

## On-demand invocation

### Default delivery path

**Target repo’s GitHub Issues → `intake-task` → `grilling` → confirmed brief → `run-paseo-workflow`.** Use an existing issue URL, or start in chat and ask to file it in the product repo. For work on skill-mono, use the [delivery task form](https://github.com/0xroylee/skill-mono/issues/new?template=task.yml). Other repos can use ordinary issues.

| When | Skills used |
| --- | --- |
| Every new delivery task | `intake-task` owns intake. Use the host's `grilling` skill for open decisions, or the bundled interview procedure on a fresh host. Once the requester confirms the brief, `run-paseo-workflow` owns delivery. |
| An automation needs designing | `design-automation-flow` informs grilling and planning. A design-only request returns a specification and dry-run scenarios. An implementation request proceeds to build and review. |
| A feature, interface, UI or known bug is affected | Consult `create-product-feature-map` and its sync worker as relevant, `codebase-design` for interface changes, `pr-review-with-screenshots` for visible UI, and `bug-faq` for relevant incidents. |
| A repo needs initial agent instructions | Run `init-agents` on request. |

For example: `$intake-task Design an automation for issue #42. I want the design and acceptance scenarios only.`

**Upgrading an existing host.** The former `paseo-plan-build-review` and `product-feature-map` commands are now `run-paseo-workflow` and `create-product-feature-map`. Rerun the installer for repo-linked installations. For independent copies, update both skills, the screenshot review instructions and the feature-map worker profile from this checkout. Retire old skill entries after verifying the new ones. If you set the old workflow name in personal `skillOverrides`, move that value to the new name. Past runs still use the same run-record directory.

**Quick setup.** From a persistent checkout, run `./scripts/install-skills.sh all` (or select `codex` or `claude`) and open a new session. The [installer](scripts/install-skills.sh) links skills and native worker profiles, honors each host's config directory and reports conflicting existing entries without replacing them. Keep the checkout at the same path. Personal settings are managed separately.

Use `$create-product-feature-map` in Codex or `/create-product-feature-map` in Claude Code to create a map in a product repo. To install its worker on another host, install the skill and copy [the Codex profile](agents/codex/feature-map-sync.toml) to `~/.codex/agents/feature-map-sync.toml` or [the Claude Code profile](agents/claude/feature-map-sync.md) to `~/.claude/agents/feature-map-sync.md`. Start a new session. Ask “Use the feature-map-sync worker to review the map against this checkout” for findings, or “Use feature-map-sync to sync docs/feature-map.md against this checkout” to update it.

Claude Code loads [the shared project settings](.claude/settings.json) when started in this repo. To use the same invocation policy elsewhere, merge its two `skillOverrides` into your personal Claude settings, or pass `--settings /absolute/path/to/skill-mono/.claude/settings.json` for one session.

Invoke the workflow with `/run-paseo-workflow` in Claude Code or `$run-paseo-workflow` in Codex. Codex reads the explicit-only policy from the skill's bundled `agents/openai.yaml`.

Run `/init-agents` in Claude or `$init-agents` in Codex from the target repository. To convert historical fixes into executable properties as part of the run, explicitly request a backfill.
