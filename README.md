<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/social/readme-hero-dark.svg">
  <img src="brand/social/readme-hero.svg" alt="coffee bean. Requests in. Reviewed pull requests out." width="100%">
</picture>

Coffee Bean turns your existing agent tools into a software factory where blueprints define the production line and workers build, test, and refine each change.

You describe a change in your coding assistant, Lark or a GitHub issue. Bean asks only the questions you need to answer, then plans, builds, tests and reviews the change, and sends you the pull request.

```sh
curl -fsSL https://raw.githubusercontent.com/0xroylee/coffee-bean/main/install.sh | sh
```

## Inside the software factory

Imagine a shop owner asks, “Can customers cancel an order before it ships?” The button is the easy part. A customer might tap it twice. A warehouse worker might mark the order as shipped while the customer still has the page open. The shop owner decides what should happen in those moments. Those decisions give the team something concrete to build and test.

The blueprint shows how that request moves through the factory. A worker builds the cancellation flow and tests the refund. Suppose an independent reviewer finds that two taps can issue two refunds. The work goes back with a specific case to fix. The reviewer can then check the correction against the shop owner’s rule. On the Board, the team can see where the work is, who owns it, and what has to happen before the change can ship.

Our vision is for teams to own their production line and keep improving it. The next time the shop asks for a change to payments, the team can make duplicate requests a standard check in its blueprint. That lesson stays with the team even when it changes models or workers. Coffee Bean supplies the blueprint and the Board. Herdr and Paseo can run local jobs today, and Orca is a planned integration.

## What you get

| | |
| --- | --- |
| <img src="brand/mascot/poses/automation.svg" width="96" alt=""> | **Automation.** One request goes to one reviewed PR. Start it from Claude Code, Codex, a GitHub issue or a Lark group. A coordinator decides when to delegate. An independent reviewer checks the result before publication. |
| <img src="brand/mascot/poses/blueprint.svg" width="96" alt=""> | **Blueprint.** Run `bean board` to see stages, role owners, and active workers. Choose a project preset to set the default role routes. |
| <img src="brand/mascot/poses/benchmark.svg" width="96" alt=""> | **Benchmarking.** Compare two versions of a skill or workflow on the same cases. Behavior is scored first, then tokens and time. |

## Works with

| | Supported | Planned |
| --- | --- | --- |
| **Coding assistants** | Claude Code, Codex, Pi | |
| **Models** | Models and effort levels available on the selected harness and host | |
| **Start work from** | Claude Code, Codex, GitHub issues, Lark | Slack, Linear |
| **Publish to** | GitHub pull requests | |
| **Install** | One `curl` command, or `git clone` | `npx coffee-bean` |

By default, a bounded task is coordinated by Sonnet 5.5 High. Work that needs planning with you is coordinated by Opus 5.5 High. [Coordinator selection](automation/coffee-bean/skills/intake-task/references/handoff.md#choose-the-coordinator)

## Your first pull request in three steps

<a id="on-demand-invocation"></a>

**Before you start:** you need Git, Node.js 24 or later with npm, and a signed-in Claude Code, Codex, or Pi. To get PRs delivered, you also need a [Paseo](https://paseo.sh) host with your assistant and GitHub signed in.

**1. Install.** Paste the command above into a terminal. It downloads Coffee Bean to `~/.coffee-bean`, installs the Claude Code and Codex skills, and adds the `bean` command. For Pi, add `-s -- pi` after `sh`.

**2. Ask.** Open your assistant in the project you want to change and describe the change.

```text
/intake-task Add a "Cancel order" button that refunds orders cancelled before shipment.
```

Use `$intake-task` in Codex or `/skill:intake-task` in Pi. You can also paste a GitHub issue URL in place of the description.

**3. Confirm.** Bean checks the code, asks about the decisions only you can make, and shows a brief. When the brief is right, reply:

```text
I confirm this brief. Implement it, run the checks and get an independent review. After it passes, open the PR and send me its URL.
```

Bean replies with the PR link. Merging and deploying stay your call. Each needs its own approval.

New to all this? The [delivery handbook](docs/delivery-handbook.md) walks a small issue through to its first PR.

## Choose a project blueprint

Run `bean onboard` in the product checkout. Mixed uses Claude Code to coordinate and Codex to implement and independently review. Choose another preset or edit a role before saving. Onboarding creates an editable `.coffee-bean/blueprint.yaml` when the project has none and opens the flow in `bean board`. Use `+` and `-` to zoom, `0` to fit, and Shift+arrows to pan. After saving, it asks whether to create or enhance `AGENTS.md` with [init-agents](skills/init-agents/SKILL.md), run by the preset's coordinator. For scripts, use `bean onboard --preset mixed`, and add `--init-agents` to answer yes. Commit `.coffee-bean/config.json` to apply the role settings to new managed runs. [Preset and routing details](automation/coffee-bean/skills/intake-task/references/repo-config.md#choose-a-project-preset)

## Everyday commands

| Command | What it does |
| --- | --- |
| `bean update` | Updates a Git checkout, builds its Node commands and links new skills. Run it from any folder. |
| `bean board` | Opens the delivery blueprint in the terminal. Needs Node.js 24 or later. [More](automation/coffee-bean/lark/README.md#open-the-terminal-board) |
| `bean job` | Starts and continues a local job through Paseo or a dedicated Herdr session. The board's Workers page shows each job's backend, receipt and actions. [More](docs/runtime-adapter-plan.md#run-local-jobs) |
| `bean where` | Prints where Coffee Bean is installed. |
| Intake skill | Use `/intake-task` in Claude Code, `$intake-task` in Codex, or `/skill:intake-task` in Pi. |

<a id="install-on-a-paseo-host"></a>

<details>
<summary><b>Install options and troubleshooting</b></summary>

- **Only one assistant:** `curl -fsSL https://raw.githubusercontent.com/0xroylee/coffee-bean/main/install.sh | sh -s -- codex`, or use `claude` or `pi` in place of `codex`. Use the same name when updating: `bean update codex`.
- **Install somewhere else:** set `COFFEE_BEAN_HOME=/path/to/folder` before `sh`.
- **Install from a release:** download `coffee-bean-node.tar.gz` from [Releases](https://github.com/0xroylee/coffee-bean/releases), extract it into a permanent directory, and run `./install` in that directory. The prebuilt commands run with Node.js 24 or later. To upgrade, put the new archive at the same installation path and run `./install` again.
- **Publish a release:** push a version tag such as `v1.2.3` on a commit on `main`. GitHub Actions builds and checks the Node package, then creates the Release with the archive attached.
- **Build a source checkout:** run `./install` to build and link the commands. The installer uses your installed Bun or runs the pinned Bun version through npm for the build.
- **From a clone:** `git clone https://github.com/0xroylee/coffee-bean.git && cd coffee-bean && ./install`. Keep the folder in place, because the skills link back to it.
- **`bean: command not found`:** run `export PATH="$HOME/.local/bin:$PATH"` and add that line to your shell profile (`~/.zshrc` or `~/.bashrc`).
- **"Conflict, existing entry preserved":** you already have a skill or worker with the same name. Run `bean update all --backup-existing` to back up yours and use Coffee Bean's.
- **Upgrading from `skill-mono`:** your old `skill-mono` command still works and points to `bean`. Run `skill-mono update` once to install `bean`.

</details>

## Start from Lark or a GitHub issue

- **Lark:** mention Coffee Bean in a group and describe the task. The bot asks its questions in the thread, files the issue and posts the PR link there. [Set up the Lark listener](automation/coffee-bean/lark/README.md#install-the-listener)
- **GitHub issue:** paste the issue URL after `/intake-task`. [Start a task](automation/coffee-bean/README.md#start-a-task)

<a id="default-delivery-path"></a>

## How a delivery runs

**Request or issue → clarify the brief → you confirm → plan → build → test → independent review → PR.**

- A reviewer finding blocks delivery only when there is evidence of a broken requirement, behavior or repository rule. Priorities run from P0, critical, to P3, minor. P2 and P3 findings are advisory by default. [Review priorities](docs/delivery-handbook.md#read-review-priorities) · [Verdict rules](skills/run-paseo-workflow/references/review.md#decide-and-act)
- Other routes: include `intake-only` to stop at the brief. For **local delivery**, confirm with `Implement, test and review locally. Deliver the reviewed diff.` You can also ask for **design only** or **review only**. [Delivery routes](automation/coffee-bean/README.md#start-a-task)
- Run records live under `~/.local/state/paseo-plan-build-review/` on the Paseo host. To trace a worker, run `paseo agent logs <agent-id>`. [Launch and verification guide](skills/run-paseo-workflow/references/launch-gate.md)

<a id="set-up-a-product-project"></a>

## Set up a product project

For a product feature map, paste the [project setup prompt](docs/install-workdesk.md) into your assistant from the product checkout. It runs the [setup script](scripts/setup-project.mjs), checks the resulting map and offers to create or enhance `AGENTS.md`.

## Build on Coffee Bean

<a id="create-or-improve-a-skill"></a>

**Create or improve a skill.** Every bundled skill follows the [authoring guide](skills/author-skill/SKILL.md). Try `/author-skill Improve intake-task so a status question stays in chat.` Check one request that should trigger the skill and one that should take a different route.

<a id="review-a-skill"></a>

**Review a skill.** `/review-skill Review skills/intake-task for how it handles dependent questions.` The [review guide](skills/review-skill/SKILL.md) separates confirmed problems from cases that still need a test.

<a id="label-a-pull-request"></a>

**Label a pull request.** `/label-pr-by-area Label <PR URL> by affected modules and features`. Say "suggest labels" for a read-only preview. [Labeling guide](skills/label-pr-by-area/SKILL.md)

<a id="try-a-workflow-comparison"></a>

<details>
<summary><b>Benchmark two versions of a skill</b></summary>

The [planning benchmark examples](examples/benchmarks/planning/README.md) compare two skill revisions on a price editor, an inventory CLI and a one-link README fix. Open this repo in your assistant and paste:

```text
/run-paseo-workflow Compare intake-task at 0072a2e and 9b66c00 with a mock tracker and dispatcher.
Test a confirmed README fix, an undecided refund policy and a repeated confirmation after a lost dispatch receipt.
Run each case three times per version in fresh sessions. Alternate A/B order and fix the model, effort, tools and case inputs.
Record questions, dispatches, original-run recovery, input/output tokens, cache reads and elapsed time. Score behavior first. Compare costs only for pairs that both passed.
```

To exercise local delivery with real workers in a throwaway repo:

```text
/run-paseo-workflow Verify local delivery end to end in a disposable repo with a failing README check and a confirmed synthetic issue. Run plan, build, test and independent review. Save the original failure, passing checks, reviewed diff, verdict and any operator approvals.
```

Scoring rules are in the [comparison procedure](skills/run-paseo-workflow/references/compare-runs.md).

</details>

For every skill, entry point and check, see the [feature map](docs/feature-map.md). Bean's look, logo and colours are in the [brand kit](brand/README.md).
