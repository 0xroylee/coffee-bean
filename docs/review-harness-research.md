# Pi and Codex for independent review

Coffee Bean selects one independent Codex reviewer for Mixed. The previous Pi GPT-6.2 Sol High route has replay evidence in this repository and remains available as a role override. The published comparisons below describe their benchmark configurations. [Coffee Bean review replay](../examples/benchmarks/planning/boundary/results.md#repeated-reviews-on-editable-candidates)

## Published comparisons

Quickchat ran both reviewers on the same public pull requests and the same model. On GPT-6.1 Sol, its final configuration test covered 185 PRs with 520 coded defects. A partial match earned half credit. Prices are API list-price equivalents computed from token use. [Released dataset](https://huggingface.co/datasets/QuickchatAI/quickreview-bench) · [Method and price calculations](https://quickchat.ai/post/same-model-six-code-reviewers-38-to-81-percent-of-the-bugs#8-costs-times-and-the-arithmetic)

| Configuration on GPT-6.1 Sol | Defects found | High-severity defects found | Comments graded correct | Mean cost per PR |
| --- | ---: | ---: | ---: | ---: |
| `pi-review` panel, three reviewers at high effort | 347.5/520 (66.8%) | 80/90 (88.9%) | 89.4% | $0.27 |
| Native Codex CLI, high effort | 287/520 (55.2%) | 81/90 (90.0%) | 92.7% | $0.14 |

Pi’s panel found more defects overall. High-severity detection was nearly tied, and Codex had a higher share of correct comments at a lower mean cost. The study used AI graders and an answer key that included findings from earlier reviews. Its author builds another tool in the comparison and reports that a human audit of the answer key was pending. [Benchmark limitations](https://quickchat.ai/post/two-ai-judges-agree-on-the-bugs-and-split-on-the-reviews)

In the closer single-reviewer trial on 40 PRs with GPT-6 Sol at high effort, `pi-review` found 71/115 defects and Codex found 64/115. A recount of the published usage records gives 43.4k fresh tokens per PR for Pi and 53.8k for Codex, where fresh means uncached input plus output. Correct comments accounted for 78/110 for Pi and 74/95 for Codex. The reported mean costs were $0.17 and $0.24 per PR. Each configuration ran once. The author observed 4–8 percentage points of variation in small repeat sets for their own tool, so the six-point gap deserves a repeat before it informs a switch. [Configuration trials](https://quickchat.ai/post/same-model-six-code-reviewers-38-to-81-percent-of-the-bugs)

The Pi harness exposes model selection, tool selection, and a JSON event stream. The separately installed `pi-review` extension supplies its own review workflow. Codex provides a dedicated `codex review` command with base, commit, and uncommitted-change targets. A comparison that uses those two review entry points measures the products’ prompts, tools, and orchestration together. [Pi CLI](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/cli.md) · [pi-review extension](https://github.com/earendil-works/pi-review) · [Codex CLI reference](https://learn.chatgpt.com/docs/developer-commands?surface=cli#codex-review)

HarnessTax held the model fixed across coding harnesses, found Pi on the cost–success frontier across four task suites, and reported a median 1.33× cost ratio among pairs with similar success rates in three suites. It measured task completion on implementation and terminal benchmarks. Use it as a reason to measure tokens, caching, and elapsed time in reviews. [HarnessTax](https://arxiv.org/html/2612.05657v1)

## Measure the Coffee Bean decision

Start with the existing two faulty diffs and their clean controls. Run each through a fresh Pi session and a fresh Codex session, three times each, for 12 matched pairs. Alternate which harness runs first. Use GPT-6.2 Sol High, the same frozen candidate and brief, the same review rules and check receipts, and equivalent read-only permissions. Keep the scoring key private. Record CLI, prompt and model versions, verified routing, and any unavoidable tool differences. If the proposed replacement is native `codex review`, run that as a separate product comparison. [Frozen candidate replay](../examples/benchmarks/planning/README.md#repeat-the-review-on-editable-candidates) · [Comparison procedure](../skills/run-paseo-workflow/references/compare-runs.md)

Score confirmed blockers, false blocks on controls, verdict validity, and candidate identity first. Keep timeouts, missing evidence, retries, and permission interruptions visible. For quality-qualified pairs, compare fresh tokens, cache reads, wall time, and the effort needed to reconcile the review receipt. Require comparable blocker recall and clean-case pass rates before treating any cost difference as a reason to switch. Use additional fresh candidates if the pilot shows a close result. [Coffee Bean review criteria](../skills/run-paseo-workflow/references/review.md#dispatch-one-reviewer)
