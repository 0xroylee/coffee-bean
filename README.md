# skill-mono

Roy's collection of agent skills. Each directory under `skills/` contains a `SKILL.md` entry point.

Find an outcome, its entry point and related flows in the [product feature map](docs/feature-map.md).

| Skill | Purpose |
| --- | --- |
| [bug-faq](skills/bug-faq/SKILL.md) | Look up a recurring symptom or document a confirmed bug, its fix and prevention. See the [repo FAQ](docs/bug-faq.md). |
| [product-feature-map](skills/product-feature-map/SKILL.md) | Create or maintain a planner-readable map of user actions, outcomes and checks. |
| [init-agents](skills/init-agents/SKILL.md) | Initialize or refresh a repository guide and its local CodeGraph index. |
| [paseo-plan-build-review](skills/paseo-plan-build-review/SKILL.md) | Coordinate planning, Fast development, independent review and replanning in Paseo. |
| [pr-review-with-screenshots](skills/pr-review-with-screenshots/SKILL.md) | Review shipped UI or prototypes against screenshots of the frozen candidate. |

Keep the skills in sibling directories when installing them together. The planner uses the separately installed `codebase-design` skill when a change creates or alters a module interface.

## On-demand invocation

**Quick setup.** From a persistent checkout, run `./scripts/install-skills.sh all` (or select `codex` or `claude`) and open a new session. The [installer](scripts/install-skills.sh) links skills and native worker profiles, honors each host's config directory and reports conflicting existing entries without replacing them. Keep the checkout at the same path. Personal settings are managed separately.

Use `$product-feature-map` in Codex or `/product-feature-map` in Claude Code to create a map in a product repo. To install its worker on another host, install the skill and copy [the Codex profile](agents/codex/feature-map-sync.toml) to `~/.codex/agents/feature-map-sync.toml` or [the Claude Code profile](agents/claude/feature-map-sync.md) to `~/.claude/agents/feature-map-sync.md`. Start a new session. Ask “Use the feature-map-sync worker to review the map against this checkout” for findings, or “Use feature-map-sync to sync docs/feature-map.md against this checkout” to update it.

Claude Code loads [the shared project settings](.claude/settings.json) when started in this repo. To use the same invocation policy elsewhere, merge its two `skillOverrides` into your personal Claude settings, or pass `--settings /absolute/path/to/skill-mono/.claude/settings.json` for one session.

Invoke the workflow with `/paseo-plan-build-review` in Claude Code or `$paseo-plan-build-review` in Codex. Codex reads the explicit-only policy from the skill's bundled `agents/openai.yaml`.

| Role | Skills used during a workflow run |
| --- | --- |
| Coordinator | `paseo-plan-build-review` when explicitly invoked |
| Planner | `codebase-design` for a new or changed module interface |
| Implementer | No additional skill by default |
| Reviewer | `codebase-design` for a plan with module design, and `pr-review-with-screenshots` for a visible UI change |

Run `/init-agents` in Claude or `$init-agents` in Codex from the target repository. To convert historical fixes into executable properties as part of the run, explicitly request a backfill.
