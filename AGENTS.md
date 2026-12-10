# Working in Coffee Bean

When creating or changing any bundled skill, follow [author-skill](skills/author-skill/SKILL.md). This includes the Coffee Bean skills.

Use the [feature map](docs/feature-map.md) to find an outcome, entry point or evidence. Use the [README](README.md) for installation and invocation.

For new delivery work, use the [default delivery path](README.md#default-delivery-path). Bring the same confirmed issue brief into Paseo kickoff.

When publishing a PR to Coffee Bean, use [label-pr-by-area](skills/label-pr-by-area/SKILL.md). Use `module:skills` for the bundled skill collection and `module:coffee-bean` for the automation package when each is affected. Use `feature:<id>` for a changed capability in the feature map. Create missing labels in these namespaces as needed for the PR.

## Make the change

- Derive setup, acceptance checks and evidence from the target project. Keep stack-specific helpers conditional. Verify reusable workflow changes against a different kind of project before treating them as general defaults.

- State the observable outcome. Edit the skill or stage reference that owns the decision. Keep the entry point short and link shared rules from their owner.
- Check the callers before changing a skill name, feature ID, verdict or worker contract. For worker changes, check both the [Codex profile](agents/codex/feature-map-sync.toml) and [Claude Code profile](agents/claude/feature-map-sync.md). For invocation changes, check the skill's metadata and [Claude settings](.claude/settings.json).
- When a mapped outcome, entry point, check or relationship changes, follow the [map sync procedure](skills/run-paseo-workflow/references/implement.md#sync-an-existing-product-map) before freezing the candidate. Map review is read-only. An explicit sync owns only the assigned map pages.

## Verify the decision

For a known symptom, check the [bug FAQ](docs/bug-faq.md). After confirming a reusable fix, update the matching entry with its reproduction and prevention check using the [bug-faq skill](skills/bug-faq/SKILL.md).

Start with the smallest realistic request through the affected entry point. Keep a reproducible failing case for each confirmed bug and generalize the behavior it should protect. For an implicit invariant, spell out its assumptions and observable result, then seek a proof or counterexample. Label the limits of a fixture or desk check. Use a narrower check when an end-to-end run cannot exercise the condition, and say what it covers.

For example, a reviewer finds an unreachable button and suggests aligning two labels. Only the demonstrated reachability failure enters the fix assignment. After it is fixed, optional alignment alone permits a pass when required checks succeed. Use the [verdict rules](skills/run-paseo-workflow/references/review.md#decide-and-act) to judge the result.

Verify changed relative links and anchors, parse any changed profile metadata, and run `git diff --check`. Use the [comparison procedure](skills/run-paseo-workflow/references/compare-runs.md) for claims about review quality, tokens or latency. Report document length separately.

## Find evidence

Use `rg` for wording and file paths. Use CodeGraph for symbol relationships when indexed source supports them. This collection is mostly Markdown and configuration, so direct reads are usually the shortest path. Keep the local `.codegraph/` index outside version control.
