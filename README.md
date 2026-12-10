# skill-mono

<img src="automation/coffee-bean/assets/coffee-bean-logo.png" alt="Coffee Bean mascot" width="220">

Use Coffee Bean to turn a request into a reviewed pull request. [Start from Lark or your coding assistant](automation/coffee-bean/README.md#start-a-task). To set up the bot, [install and run the Lark listener](automation/coffee-bean/lark/README.md#install-the-listener). To work on the code, [run the development tests](automation/coffee-bean/lark/README.md#develop-and-test-locally).

<a id="on-demand-invocation"></a>

## Install on a Paseo host

Use Git on the computer where you run Codex or Claude Code. Start in a directory where you keep projects.

```sh
git clone https://github.com/0xroylee/skill-mono.git && cd skill-mono && ./install
```

Already cloned the repo? Run `./install` inside your checkout.

**Update** from any directory after installation.

```sh
skill-mono update
```

The installer puts the `skill-mono` command in `~/.local/bin` and links skills and worker profiles for both apps. If your shell cannot find the command, run `export PATH="$HOME/.local/bin:$PATH"` and add that line to your shell profile. From the original checkout, `./install --update` also works. Keep the folder in place. Updates fast-forward the current branch and link new entries. If your older checkout has no `./install` yet, run `git pull --ff-only && ./install` once.

- To install for one app, use `./install codex` or `./install claude`. Use the same name when updating, for example `skill-mono update codex`.
- The installer reports conflicts and keeps your existing copies. To back them up and install the repo versions, run `./install all --backup-existing`.

Open a new chat in your product repo and type `$intake-task` in Codex or `/intake-task` in Claude Code. To run a delivery, use a configured Paseo host with signed-in providers and GitHub access. [Start your first task](automation/coffee-bean/README.md#start-a-task)

To open the delivery blueprint from any directory, run `skill-mono board` with Node.js 24 or later. To inspect saved work, pass `--scope` with the local group directory. Add `--view workers --snapshot` to print the selected thread and its workers. With Herdr, add `--herdr` to see which recorded Pi sessions are open there. [Terminal board](automation/coffee-bean/lark/README.md#open-the-terminal-board)

Use `skill-mono job` to start and continue a local job through Paseo or a dedicated Herdr session. The Workers board shows which backend owns each job, its latest receipt and available actions. [Run local jobs](docs/runtime-adapter-plan.md#run-local-jobs)

### Set up a product project

For CodeGraph and a project feature map, follow the [Workdesk installation prompt](https://github.com/0xroylee/skill-mono/blob/main/docs/install-workdesk.md). It runs the [project setup script](scripts/setup-project.mjs) from the product checkout and verifies the resulting map.

## Default delivery path

New to Coffee Bean? Follow the [delivery handbook](docs/delivery-handbook.md) to take a small issue through your first PR.

**Create or find the issue → clarify the brief → confirm → run Paseo → implement → test → review → open the PR.**

**Review priorities.** P0 is critical, P1 major, P2 moderate and P3 minor. At any priority, a finding blocks delivery only when evidence shows a violation of an agreed requirement, supported behavior or repository rule. P2 and P3 findings are advisory by default. Once the checks pass and the reviewer gives `PASS`, deliver the reviewed version. [P0–P3 examples in the handbook](docs/delivery-handbook.md#read-review-priorities) · [Review verdict rules](skills/run-paseo-workflow/references/review.md#decide-and-act)

### 1. Start from an idea or an issue

Open a new **Codex chat** in the repo where the change belongs. Pick one prompt. In Claude Code, use `/intake-task` in place of `$intake-task`.

**New idea** — replace the refund example with your task.

```text
$intake-task Create a GitHub issue in this repo for refunding orders cancelled before shipment. Ask up to three independent questions at once, then show me the brief for confirmation.
```

**Existing issue** — paste its URL.

```text
$intake-task Intake <issue URL>. Check the repo, ask me about open decisions, and show me the brief for confirmation.
```

### 2. Confirm what should ship

Intake checks the issue and code first. It asks you about decisions that change the outcome, such as whether a refund includes shipping. Check the scope, acceptance criteria and delivery permissions in the brief. Use the following reply in the same chat when you are ready to approve PR delivery.

```text
I confirm this brief. Implement it, run the checks and get an independent review. After it passes, commit and push to the task branch, open the PR and send me its verified URL.
```

Intake hands the confirmed brief to `run-paseo-workflow` once. A bounded task uses Sonnet 5.5 High as coordinator. Ask to plan together, or bring work with dependent milestones or an unresolved design choice, and Opus 5.5 High plans with you and coordinates delivery in the same session. The coordinator can plan, implement and test directly, or delegate a bounded task when another worker adds value. An independent reviewer checks the candidate before publication. Merge and deployment each require separate authorization. [Coordinator selection](skills/intake-task/references/handoff.md#choose-the-coordinator)

For **local delivery**, confirm with `I confirm this brief. Implement, test and review locally. Deliver the reviewed diff.` For **intake only**, include `intake-only` in your first message. You can also request **design only** for a plan or **review only** for findings and a verdict. [Delivery routes](automation/coffee-bean/README.md#start-a-task)

## Create or improve a skill

Every new or revised bundled skill follows the [authoring guideline](skills/author-skill/SKILL.md). In Codex, try `$author-skill Improve intake-task so a status question stays in chat.` In Claude Code use `/author-skill`. Check the intended request alongside one that should take a different route.

## Label a pull request

Run `$label-pr-by-area Label <PR URL> by affected modules and features` in Codex, or `/label-pr-by-area` in Claude Code. Use “suggest labels” for a read-only preview. The [labeling guide](skills/label-pr-by-area/SKILL.md) traces labels to the diff and preserves existing labels.

<details>
<summary>Benchmark examples, run records and other skills</summary>

### Review a skill

In Codex, run `$review-skill Review skills/intake-task for how it handles dependent questions.` In Claude Code use `/review-skill`. The [review guide](skills/review-skill/SKILL.md) separates confirmed problems from cases that still need a test.

### Try a workflow comparison

Use the [planning benchmark examples](examples/benchmarks/planning/README.md) to compare two skill revisions on a price editor, an inventory CLI, or a one-link README fix. Each run saves the plans for scoring against the same case.

Open `skill-mono` in Codex and paste this prompt. In Claude Code, use `/run-paseo-workflow`.

```text
$run-paseo-workflow Compare intake-task at 0072a2e and 9b66c00 with a mock tracker and dispatcher.
Test a confirmed README fix, an undecided refund policy and a repeated confirmation after a lost dispatch receipt.
Run each case three times per version in fresh sessions. Alternate A/B order and fix the model, effort, tools and case inputs.
Record questions, dispatches, original-run recovery, input/output tokens, cache reads and elapsed time. Score behavior first. Compare costs only for pairs that both passed.
```

Use a disposable repo to exercise the local route with real workers.

```text
$run-paseo-workflow Verify local delivery end to end in a disposable repo with a failing README check and a confirmed synthetic issue. Run plan, build, test and independent review. Save the original failure, passing checks, reviewed diff, verdict and any operator approvals.
```

### Trace a run

Run records live under `~/.local/state/paseo-plan-build-review/` on the Paseo host. Find your task's `run-record.md`, copy the relevant agent ID and run `paseo agent logs <agent-id>`. [Launch and verification guide](skills/run-paseo-workflow/references/launch-gate.md)

For feature maps, repo setup, automation design, UI review and known bugs, see the [skill and feature map](docs/feature-map.md). For benchmark scoring, see the [comparison procedure](skills/run-paseo-workflow/references/compare-runs.md).

</details>
