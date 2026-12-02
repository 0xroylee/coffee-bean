# skill-mono

Roy's collection of agent skills. Each directory under `skills/` contains a `SKILL.md` entry point.

Find an outcome, its entry point and related flows in the [product feature map](docs/feature-map.md). Browse Coffee Bean’s upstream skills and playbooks in [Cursor’s pstack directory](https://github.com/cursor/plugins/tree/main/pstack).

| Skill | Purpose |
| --- | --- |
| [intake-task](automation/coffee-bean/skills/intake-task/SKILL.md) | Intake a target repo's issue, clarify decisions and hand off the confirmed brief. |
| [design-automation-flow](automation/coffee-bean/skills/design-automation-flow/SKILL.md) | Specify an automation's trigger, effects, recovery and acceptance scenarios. |
| [bug-faq](skills/bug-faq/SKILL.md) | Look up a recurring symptom or document a confirmed bug, its fix and prevention. See the [repo FAQ](docs/bug-faq.md). |
| [create-product-feature-map](skills/create-product-feature-map/SKILL.md) | Create or maintain a planner-readable map of user actions, outcomes and checks. |
| [init-agents](skills/init-agents/SKILL.md) | Initialize or refresh a repository guide and its local CodeGraph index. |
| [run-paseo-workflow](skills/run-paseo-workflow/SKILL.md) | Coordinate planning, Fast development, independent review and replanning in Paseo. |
| [pr-review-with-screenshots](skills/pr-review-with-screenshots/SKILL.md) | Review shipped UI or prototypes against screenshots of the frozen candidate. |

Keep the skills in sibling directories when installing them together. The planner uses the separately installed `codebase-design` skill when a change creates or alters a module interface.

## On-demand invocation

### Set up a product project

To have an agent install and verify the skills, give it the [Workdesk installation prompt](docs/install-workdesk.md) from the target project.

Run this from the product checkout with Node, Git and a signed-in Codex CLI. Use a persistent skill-mono checkout for the skill links. On first use, clone it with `git clone https://github.com/0xroylee/skill-mono.git "$HOME/Sites/skill-mono"`.

```sh
node "$HOME/Sites/skill-mono/scripts/setup-project.mjs" --backup-existing "$PWD"
```

The [setup command](scripts/setup-project.mjs) installs this repo’s skills and map worker for Codex and Claude. With `--backup-existing` it moves earlier copies or conflicting links into a private `skill-mono-backup.*` directory under each affected host’s config directory, then links the checkout. Omit the flag to keep conflicting entries and stop for inspection.

Setup registers CodeGraph in the target project's Codex and Claude settings, initializes or syncs its index, then runs Codex with `create-product-feature-map`. It updates the project's existing canonical map or creates `docs/feature-map.md` and prints the verified path. CodeGraph's installer also manages its project guide and Claude hook. Its MCP configuration takes effect in a trusted project session. If the CodeGraph executable is missing, setup installs the official npm package globally and requires npm with a writable global prefix. Run the same command after project changes to refresh the index and map.

### Default delivery path

[Coffee Bean](automation/coffee-bean/README.md) owns the delivery path from a target repo’s GitHub issue through grilling, requester confirmation and Paseo handoff. Start with `$intake-task` in Codex or `/intake-task` in Claude Code.

Open the target product repo in a fresh Codex or Claude Code session. Paste this in chat, replacing `<issue URL>` with the issue you want to deliver. In Claude Code, replace the leading `$` with `/`.

```text
$intake-task Prepare the implementation brief for <issue URL>. Include the acceptance check. Keep delivery local and show me the brief for confirmation before dispatch.
```

After checking the scope and acceptance check, reply in the same chat with `I confirm this brief. Start local implementation and independent review. Deliver the reviewed diff.` Intake hands the confirmed brief to Paseo once. To stop at the brief, include `intake-only` in the initial request.

Use `create-product-feature-map` and its sync worker for affected features, `codebase-design` for interface changes, `pr-review-with-screenshots` for visible UI and `bug-faq` for known incidents. Run `init-agents` on request for initial repo setup.

**Upgrading an existing host.** The former `paseo-plan-build-review` and `product-feature-map` commands are now `run-paseo-workflow` and `create-product-feature-map`. Rerun the installer for repo-linked installations. For independent copies, update both skills, the screenshot review instructions and the feature-map worker profile from this checkout. Retire old skill entries after verifying the new ones. If you set the old workflow name in personal `skillOverrides`, move that value to the new name. Past runs still use the same run-record directory.

**Quick setup.** From a persistent checkout, run `./scripts/install-skills.sh all` (or select `codex` or `claude`) and open a new session. The [installer](scripts/install-skills.sh) links skills and native worker profiles, honors each host's config directory and reports conflicting existing entries without replacing them. Keep the checkout at the same path. Personal settings are managed separately.

Use `$create-product-feature-map` in Codex or `/create-product-feature-map` in Claude Code to create a map in a product repo. To install its worker on another host, install the skill and copy [the Codex profile](agents/codex/feature-map-sync.toml) to `~/.codex/agents/feature-map-sync.toml` or [the Claude Code profile](agents/claude/feature-map-sync.md) to `~/.claude/agents/feature-map-sync.md`. Start a new session. Ask “Use the feature-map-sync worker to review the map against this checkout” for findings, or “Use feature-map-sync to sync docs/feature-map.md against this checkout” to update it.

Claude Code loads [the shared project settings](.claude/settings.json) when started in this repo. To use the same invocation policy elsewhere, merge its two `skillOverrides` into your personal Claude settings, or pass `--settings /absolute/path/to/skill-mono/.claude/settings.json` for one session.

Invoke the workflow with `/run-paseo-workflow` in Claude Code or `$run-paseo-workflow` in Codex. Codex reads the explicit-only policy from the skill's bundled `agents/openai.yaml`.

Run `/init-agents` in Claude or `$init-agents` in Codex from the target repository. To convert historical fixes into executable properties as part of the run, explicitly request a backfill.

### Try a workflow comparison

Open the checkout containing both skill revisions. Paste this in Codex chat to run the three-case comparison. Use `/run-paseo-workflow` for the same prompt in Claude Code.

```text
$run-paseo-workflow Compare intake-task at 0072a2e and 9b66c00. Use a mock tracker and dispatcher. Test a confirmed README fix (one dispatch), an undecided refund policy (ask about the policy and wait), and a repeated confirmation after a lost dispatch receipt (recover the original run). Run each case three times per version in fresh sessions. Alternate A/B order and keep the model, effort, tools and case inputs fixed. Record questions, dispatches, original-run recovery, input/output tokens, cache reads and wall time. Score behavior first, then compare costs for pairs that both passed.
```

For an end-to-end check with real workers, use this prompt on a configured Paseo host. The expected result is a local patch, passing checks and an independent verdict on the same frozen diff. The [comparison procedure](skills/run-paseo-workflow/references/compare-runs.md) defines how to score repeated trials.

```text
$run-paseo-workflow Verify the local implementation route end to end. Use a disposable repo with a failing README check and a confirmed synthetic issue. Run real planning, implementation and independent review. Save the baseline failure, passing check output, reviewed diff, verdict and any operator approvals. Keep delivery local.
```
