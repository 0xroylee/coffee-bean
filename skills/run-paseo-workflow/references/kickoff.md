# Kickoff: discovery, run record, budgets, coordinator limits

Read this once at the start of a run and again when a new unit is added.

## One coordinator per run

1. The invoker reads the run record before reuse or launch.
2. The invoker matches a managed owner by agent ID and an unmanaged owner by Claude session ID.
3. If an owner is recorded, the invoker returns to that coordinator. If that coordinator cannot continue, the invoker stops under `recovery.md`.
4. The invoker does not launch a second coordinator.
5. The invoker reuses its own Sonnet session only if no owner is recorded or the record names that session.
6. A reused invoker checks itself by the "Reused invoker" row in `launch-gate.md`, in the current kickoff turn. The invoker records the joined `requestRef`, model and effort before substantive work.
7. The invoker records the Paseo agent ID for a managed session. The invoker records "unmanaged, no Paseo agent ID" and the session ID for an unmanaged session.
8. The invoker reconciles an unknown launch or send outcome under `recovery.md`.

### Find the unmanaged session ID

1. The invoker reads the "Claude session ID" bullet in the loaded `SKILL.md`.
2. If the bullet shows a UUID, the invoker uses that UUID as the session ID.
3. If the bullet shows the placeholder with a dollar sign and braces, the invoker uses the marker method below. The same applies if the invoker read the file directly and not as a loaded skill.
4. The invoker writes a unique marker token into its own session, for example with `echo <marker>`.
5. The invoker searches `~/.claude/projects/<cwd slug>/` for jsonl files that contain the marker.
6. The invoker requires exactly one file that matches and uses its filename as the session ID.
7. If zero or several files match, the invoker stops and reports. Do not pick the newest transcript. Do not launch another coordinator.

### Launch and receipt

If intake has claimed a managed coordinator, use the returned agent ID and token for the launch gate. Honor the handoff action before sending the initial packet.

Launch only if no owner is recorded and the invoker cannot be reused. The example uses the default `--thinking high`. The invoker uses the selected effort if the user overrides it.

```text
PASEO run --no-wait --json --workspace <workspace_id> --title "<run>/coordinator/1" --provider claude --model claude-sonnet-5-5 --thinking high --mode auto "<preflight prompt>"
```

Launch the coordinator in Paseo `auto` mode. In `default` mode, every first use of a tool sends a permission prompt to the person.

1. The invoker saves the raw launch receipt and the known IDs: agent ID, attempt token, selected effort and requested route. The invoker records the Claude session ID from `runtimeInfo.sessionId` in `~/.paseo/agents/<slug>/<agent_id>.json`.
2. The invoker verifies the exact `READY <token>` reply by the "Launch" row in `launch-gate.md`.
3. The invoker appends the observed route and the matched `requestRef` to the run record.
4. The invoker sends the handoff packet after step 3. The packet holds the absolute host path to `SKILL.md`, the run record path, role, token, objective, workspace, constraints and quoted authorization.
5. The packet tells the child to read `SKILL.md` now and each reference at its stage. The child does not rely on automatic skill discovery.
6. The coordinator owns dispatch, plan acceptance and decisions when evidence conflicts.
7. A managed invoker watches the coordinator until the run ends with a Paseo heartbeat on its own agent: the `create_heartbeat` tool or `PASEO heartbeat create`, for example `--cron '*/20 * * * *' --expires-in 12h`. A background shell watcher stops after 2 hours in Claude Code, and a run usually lasts longer. Each heartbeat prompt checks the coordinator's status and pending permissions, answers the permissions under "Wait" in `launch-gate.md`, and reports changes to the user. A heartbeat that fires while the invoker is busy fails with "already has an active run" and does not run again. The next heartbeat runs normally. When the coordinator reports the end of the run, the invoker deletes the heartbeat with `delete_heartbeat`. The invoker records the heartbeat ID in the run record. An unmanaged invoker has no heartbeat. It tells the user that status checks occur when the user asks for them.

### Effort changes

The coordinator selects effort under Roles in `SKILL.md`. The coordinator changes effort in place on its one agent ID. The check for a self update or a controller update follows the Claude table in `launch-gate.md`. An unmanaged coordinator asks the user to change its effort and records the authorization before it continues. The coordinator records the reason, selected effort, attempt token, observed route and matched `requestRef` in the run record.

## Discover and resume

Resolve the Paseo CLI once: the execution host's configured CLI or `paseo` on PATH; on this Mac the bundled fallback is `/Applications/Paseo.app/Contents/Resources/bin/paseo`. Preserve the selected daemon (`--host` or `--home`, when applicable) across every command. Do not switch to a different daemon after a connection failure.

Read installed `run`, `send`, `inspect`, `wait`, and workspace help. Run `PASEO provider diagnostic <provider> --json` and `PASEO provider models <provider> --thinking --json` for each selected provider. When Fast is selected, check the development model's Fast capability and verify the actual turn at launch. For Pi roles, also require `pi auth check --provider openai-codex --model <bare GPT model ID> --json` to report ready on the same host. If login is needed, ask the user to complete it without exposing credentials.

Resolve the caller's workspace or match the requested directory with `PASEO workspace ls --json`. Pass the exact workspace ID at launch. For a Git change, create an isolated worktree from the recorded base (`PASEO workspace create --isolation worktree --mode branch-off --base <ref> --new-branch <name>`). Read the target repo’s instructions, manifests, lockfiles and CI for the affected package. If the assigned checks need the project's documented setup, run it in each new unit worktree before the first implementer starts, because implementers have no network (`safety-boundaries.md` §3). A documentation or binary-only change may need no dependency installation. Keep remote workspace paths and agent identities on their owning host.

Before creating anything, inspect the run record and recorded agents. Resume completed stages from accepted reports; inspect unknown launch or send outcomes before retrying so uncertainty cannot create a duplicate writer. Resume with the coordinator recorded in the run record.

## Run record

Keep it outside tracked source under `~/.local/state/paseo-plan-build-review/<run>/run-record.md`. Record: objective and the exact words that authorize each action class (implement, commit, push, PR, issue writes; merges and deploys are never implied), the request class (question, design, review, implementation or explicit comparison), the coordinator's agent ID and session ID with each effort change and its reason, workspace and baseline per unit, accepted plan, each role/attempt's agent ID with requested and observed route, checkpoint and report paths, stage, frozen candidate identity, verdict, recovery count, correction count, and the budget table below.

## Budgets and the exhaustion action (set before the first implementer starts)

For every unit write a line like:

```
unit <key>: corrections ≤ 2 | tokens ≤ <N>M (implement + review) | wall clock ≤ <H>h
on token/time exhaustion: A or B | parent tracking issue: <repo and number, if known>
```

- The correction limit in `review.md` is fixed. Record tokens and wall time separately. The default token estimate is about 10× the first implementation's usage. For review-only work use the requested allowance, or estimate from a comparable review. Label estimates provisional.
- If a token or time budget runs out first, use the following action. Default to B unless the user authorized A. If unresolved findings already qualify for the sub-issue handoff under `review.md`, follow that handoff instead.
  - **A** — commit the last reviewed candidate as it is, open a **draft** PR whose body states the verdict and lists the open findings with locations and a suggested direction, post the same on the tracking issue, stop the unit.
  - **B** — commit nothing further, report the verdict and findings to the user, stop the unit.
- Change a token or time budget only when the user names the unit and the new value. Record the change. A larger resource budget does not buy another correction.
- Before each review or correction, tally completed implementer and reviewer sessions once by provider session ID (see `finish.md`). Record used and remaining tokens and wall time under the unit's existing budget. Separate cache reads from fresh input and output. Reconcile missing usage against provider records. If still unavailable, record known usage and the gap; keep the wall-clock limit. For a hard token cap, dispatch only within a verified remaining allowance. On confirmed exhaustion apply the recorded action. Use the remaining allowance in the assignment. Sample live usage during normal status checks when available.
- Post one status line when the unit reaches its second correction or crosses half its token budget.

## What the coordinator can do itself

The rules are in `safety-boundaries.md` §1 and §2. Read them at kickoff and quote the user's authorizing words in the run record.

At kickoff, list the project-specific commands the coordinator must run outside the worker sandbox, such as a dependency fetch, an isolated integration check or an authorized CI retry. Use the affected package's actual toolchain. If a new outside-sandbox command is needed, follow the authorization rule in §2.

## Parallel units

Parallel work needs disjoint files, isolated worktrees from the same recorded baseline, and one owner per shared file. Start every ready unit before waiting. When two units touch adjacent lines, finish both, then stack the later one on the earlier one with a merge commit (coordinator exception 2) and say "stacked on #N" in the PR. A guard whose baseline is keyed by file path is assembled last, on top of every file-moving unit.

## Consume the confirmed intake

Carry the source issue, confirmed outcome and scope, acceptance check, delivery route, and quoted authorization into the run record. Use the issue as the unit's parent. On resume, match the existing run before starting a worker. For a chat-only draft, keep its stable source reference and record any pending issue operation.

For a Coffee Bean handoff, record the confirmed settings file alongside the baseline. Read its model and effort overrides before selecting each role. Apply the existing launch gate and record the observed route. Fixes reuse the original build route. On resume read the recorded settings file.

Use role defaults unless overridden. Record known budgets, the exhaustion action, authorized checks and publication permissions. Ask only about unresolved decisions that block the selected route. A material change to the agreed brief goes back to the requester; preserve completed stages that still apply.
