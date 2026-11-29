# skill-mono

Roy's collection of agent skills. Each directory under `skills/` contains a `SKILL.md` entry point.

| Skill | Purpose |
| --- | --- |
| [paseo-plan-build-review](skills/paseo-plan-build-review/SKILL.md) | Coordinate planning, Fast development, independent review and replanning in Paseo. |
| [pr-review-with-screenshots](skills/pr-review-with-screenshots/SKILL.md) | Verify Paseo UI changes against screenshots of the frozen review candidate. |

Keep the two skills in sibling directories when installing them together. The planner uses the separately installed `codebase-design` skill when a change creates or alters a module interface.

## On-demand invocation

For Claude Code, merge the `skillOverrides` entry from [the Claude settings file](settings/claude.json) into your existing `~/.claude/settings.json`. For a single CLI session, pass `--settings /absolute/path/to/skill-mono/settings/claude.json`. Copying the skill directory alone does not apply this personal setting.

Invoke the workflow with `/paseo-plan-build-review` in Claude Code or `$paseo-plan-build-review` in Codex. Codex reads the explicit-only policy from the skill's bundled `agents/openai.yaml`.

| Role | Skills used during a workflow run |
| --- | --- |
| Coordinator | `paseo-plan-build-review` when explicitly invoked |
| Planner | `codebase-design` for a new or changed module interface |
| Implementer | No additional skill by default |
| Reviewer | `codebase-design` for a plan with module design, and `pr-review-with-screenshots` for a visible UI change |
