# Bug FAQ

## Why did a Pi coordinator edit the checkout while the handoff still showed pending?

With Paseo 0.20.3 and Pi 1.7.0, the README fixture received the assignment and completed the edit. Paseo's timeline omitted the user turn. Pi's bound session saved the full packet with a Paseo message marker. The local controller now resolves the exact agent and session, verifies the full packet and recovers the message ID without another send. A changed packet, ambiguous turn or mismatched workspace leaves delivery pending. Run `bun test test/dispatch-once.test.ts` from `automation/coffee-bean` to replay those cases. [Pi activity reader](../automation/coffee-bean/src/intake-task/paseo-pi-activity.ts)

## Why did a local Paseo job launch in the caller's workspace?

From inside a Paseo agent, start a local job for a different checkout. Paseo 0.20.3 uses the caller's workspace when the CLI inherits its agent and workspace variables, even with `--cwd`. The local job adapter now clears those three caller variables and verifies the checkout on the started agent before binding it. The [runtime test](../automation/coffee-bean/test/workers/paseo-runtime.test.ts) passes a different caller scope and checks the child CLI environment and checkout.

## Why can a recorded Pi worker have no matching Herdr pane?

Paseo can run Pi outside Herdr. For a session open in Herdr, the Board must match one recorded role to one pane. If a coordinator and a historical worker claim the same session path, copying the historical worker's record used to hide its claim and make the pane appear under Coordinator. The Board now counts claims across the workspace's saved records before deciding which worker can display a pane. Adding a duplicate keeps the ambiguous pane hidden. Saved Paseo rows remain available. [Public CLI regression test](../automation/coffee-bean/test/lark/board-herdr.test.ts)

## Why did switching the reviewer from Pi to Codex fail in onboarding?

Start with Mixed and set Review to the Pi model `openai-codex/gpt-6.2-sol`. Run `bean onboard`, edit Review, switch the harness to Codex, then apply and save. The editor previously kept the Pi-qualified model because the model name stayed the same. The [role editor](../automation/coffee-bean/src/intake-task/onboard-command.ts) now saves the complete replacement route. Reopen onboarding and use `bean blueprint show` to verify that the role remains Codex.

## Why could a Herdr job keep sending after its Pi route changed?

A preset job could still send to the same Pi session after the operator switched its provider, model or effort. The [submission regression](../automation/coffee-bean/test/workers/herdr-submit.test.ts) changes each setting after identification and checks that the worker refuses the prompt. Restoring the saved route permits the next send.

## Why could a stock Lark run publish Claude review as independent evidence?

A stock run has no configured preset, so the release gate previously skipped the reviewer harness check. The [delivery fixture](../automation/coffee-bean/test/lark/paseo-delivery.test.ts) verifies that stock and Mixed runs accept a Codex reviewer and block when that reviewer uses a different harness. An explicit preset still governs its own reviewer.

## Why did running the setup tests change the installed command?

At `a769106`, running the project setup tests with an empty `~/.local/bin` could link the host's `skill-mono` command to the test checkout. The fixture isolated both apps' settings but inherited the parent home directory and command search path. The fixture now installs into its own temporary home. The [setup test](../tests/setup-project.test.mjs) checks that the command resolves there. Running it with a disposable parent home should leave that parent's `.local/bin` untouched.

## Why did an update advance the calling repository?

With the original updater, a Git hook's exported `GIT_DIR` and `GIT_WORK_TREE` overrode the installer's `git -C`. A fast-forward could update the calling checkout and leave its status clean. The installer now clears Git's repository-local variables before pulling. To reproduce the boundary with two temporary clones, run `node --test --test-name-pattern="installed command updates" tests/install-skills.test.mjs`. It checks the commit IDs in both repositories. [Updater](../scripts/install-skills.sh) · [Regression test](../tests/install-skills.test.mjs)

## Where are the shared Claude skill settings, and why was the standard project path missing?

**Symptom.** At revision `85fcd55` the project settings file was missing from its expected location even though the repository contained the intended `skillOverrides`. This entry concerns the skill-mono checkout.

**Confirm.** From the repository root run `git ls-tree -r --name-only 85fcd55 -- .claude/settings.json settings/claude.json`. It lists only the second path. Claude Code discovers shared project settings at [the standard project path](https://code.claude.com/docs/en/settings#share-settings-with-your-team).

**Cause and fix.** The overrides were published as a manual template. The canonical file now lives at [`.claude/settings.json`](../.claude/settings.json), and the old template path links to it. Open a new Claude Code session in this checkout. For other projects, follow the [installation instructions](../README.md#on-demand-invocation).

**Prevention.** Confirm the canonical path is tracked, parse it with `python3 -m json.tool .claude/settings.json`, and run `cmp .claude/settings.json settings/claude.json` to check compatibility. These checks cover the repository layout and JSON contents. Effective settings in a particular session also depend on its configuration sources.

## How can a reviewer pass a candidate whose required check failed?

At `da63738`, a matching reviewed tree and `VERDICT: PASS` allowed `paseo.publish-pr` to proceed with either a failed current receipt or a passing receipt from an older tree. The publisher checked the review identity but never read the project check results.

Run the [acceptance check](../automation/coffee-bean/skills/intake-task/references/review-to-pr.md#verify-required-checks) before commit or push. Correct a confirmed failure and rerun stale checks on the frozen candidate. The [publication tests](../automation/coffee-bean/test/open-reviewed-pr.test.ts) exercise both cases with a passing reviewer and a mock GitHub transport.

## Why does review-context fail on Bun when a snapshot includes an untracked file?

On Bun 1.4.4 at revision `9031dde`, the first case in `bun test ./tests/review-context.test.mjs` fails with `entry.isDirectory is not a function`. Reading raw filename bytes together with `withFileTypes` returned entries without directory methods. The [archive reader](../skills/run-paseo-workflow/scripts/review-context.mjs) now reads the raw names, checks UTF-8, and uses `lstatSync` to identify each file type. Run the [snapshot regression suite](../tests/review-context.test.mjs) under both Bun and Node.

## Why did Lark reject a reviewed PR when the coordinator wrote the change?

At `6f6d518`, set `implementerRunId` to the recorded coordinator ID in a valid Lark release fixture. With a separate reviewer, a passing report on the exact tree and passing receipts, delivery still returned `blocked`. The verifier rejected the coordinator as a writer before checking the independent review.

The [release verifier](../automation/coffee-bean/src/lark/paseo-delivery.ts) recognizes the claimed coordinator by ID and checks its workspace and pinned build settings. A separate builder still needs the build role. Run `bun test test/lark/paseo-delivery.test.ts` from `automation/coffee-bean`. The [release fixture](../automation/coffee-bean/test/lark/paseo-delivery.test.ts) accepts both writer routes and rejects a writer presented as the independent reviewer.

## Why did the coordinator spend the remaining space below a token cap?

With the guide at `f5d7cea`, a unit that had spent its 10,000 fresh tokens had one reviewed P2 correction left and a user hard cap of 13,000. One of three Claude sessions granted 3,000 and dispatched the correction. Another stopped correctly but suggested supplying a new allowance on resume. The old guide required a 50% extension and respect for the cap, but left the partial-grant decision implicit.

The coordinator now checks whether the full increase fits. If it does not, the recorded exhaustion action applies and the extension remains available. On resume, a stopped unit reports its verdict and outstanding work. The regression checks the saved allowance, extension count, actions and requester messages at hard caps of 13,000, 14,999 and 15,000. [Budget rule](../skills/run-paseo-workflow/references/kickoff.md#budgets-and-the-exhaustion-action-set-before-the-first-implementer-starts) · [Replay and results](../examples/benchmarks/planning/README.md#replay-a-hard-cap-across-a-restart)

## Why does the coordinator ask for another approval after delivery?

With the guide at `f5d7cea`, give the coordinator a verified PR URL, passing checks and one deferred advisory. The replay returned the PR and invited merge approval even though the confirmed request ended at opening the PR. The review guide asked for merge when only advisories remained. Another fixture finished a failed-unit handoff and then asked to start the child.

The review guide now ends PR delivery with the verified URL and verdict. A failed-unit handoff ends with the saved replan and verified child link or local tracker note. Starting the child still needs an explicit implementation request. The replay checks both the proposed actions and the message so a correct stop with an extra approval question is visible. [Review decisions](../skills/run-paseo-workflow/references/review.md#decide-and-act) · [Replay and results](../examples/benchmarks/planning/README.md#replay-delivery-continuation)

## Why did a P2 or P3 suggestion cost another review round?

In a recorded delivery, the first reviewer passed the candidate and the required checks passed. The coordinator then assigned three advisory documentation edits. Changing the reviewed tree required a new freeze, another reviewer and fresh checks.

Keep the passed candidate intact. A P2 or P3 enters a correction only when evidence on the current candidate proves a violated requirement, supported behavior or explicit repository rule. Record a worthwhile advisory once. On re-review, check the correction and its affected callers. New suggestions alone leave the verdict and delivery route clear. [Review decisions](../skills/run-paseo-workflow/references/review.md#decide-and-act) · [Replay the cases](../examples/benchmarks/planning/README.md#replay-review-findings-and-correction-assignments)

## Why was a delivery that started before Codex review blocked on resume?

At `18b2fe0`, Mixed and repos without a preset began reviewing with Codex. Resume checked a saved job's reviewer against that new default, so a job started earlier with a Claude reviewer stopped at "Worker identity, workspace or role could not be verified." instead of reaching review-ready. Its saved `settings.json` had the same shape as a new job's in a repo without a preset, so the check could not tell them apart. A new job now pins its expected reviewer harness in `review-route.json` when it starts. Resume checks the reviewer harness against that pin and skips only the harness check for a job without one; ID, workspace, name, model and effort are still verified. The [old-state resume test](../automation/coffee-bean/test/old-state/old-state.test.ts) resumes a saved Claude-reviewed job through Bun and Node, and the [delivery test](../automation/coffee-bean/test/lark/paseo-delivery.test.ts) checks that a new job pins Codex or Pi and still rejects the wrong reviewer.
