# Scope a worker's context

Use the [Coffee Bean skill policy](../../intake-task/references/skill-policy.json) for every new assignment. `defaults` lists the skill bodies to read when entering each role. For a matching `onDemand` condition, add that skill only to its named role. Use the stage brief and required repo instructions in every case.

1. Select the role. Intake owns the intake skill. After confirmation the coordinator owns the delivery skill. A map worker starts with its map skill. Ordinary planning, build, fix and review assignments start with their stage packet.
2. Run the [selector](../../intake-task/scripts/skill-scope.mjs) on the coordinator or read the same policy directly. Name each matching need. At the substantive assignment, have the owner open the selected files once or include their contents in its packet. A catalog entry alone does not load the instructions.
3. If a need appears mid-run, send only the additional skill. `--loaded` names skills already read by **this worker in its current context**. A replacement gets a fresh selection. Instructions already read remain in a reused conversation. For a user-named skill or a skill required by the target repo, add its exact source and reason to this assignment only. For a pinned upstream playbook, use the stage's source link. Keep any explicit hard allowlist in force. A permanent default or automatic trigger belongs in the policy.
4. Keep the skill's supporting references lazy. Preserve existing missing-skill handling. For example, if `grilling` is unavailable, omit that need, load the remaining selection, and use intake’s bundled interview. Report a missing required skill to the coordinator.

The selector prints names by default. With one or more `--from` options it reads only the selected `SKILL.md` files, searching those host roots in order, and returns their paths and instructions. Send the result to the assignment once. If a required file is missing, the command reports the name and emits no partial packet.

```sh
node "$intake_skill/scripts/skill-scope.mjs" planner
node "$intake_skill/scripts/skill-scope.mjs" reviewer --need pr-review-with-screenshots --from "$worker_skills"
```

Start with zero task-specific MCP servers. Keep Paseo control with the coordinator. Add tracker or forge access for an authorized issue or PR operation, or a specific tool needed by a worker's check. Record the requested scope and carry it to recovery attempts.

## Apply the limit at launch

- **Claude workers in Paseo.** For a worker using file-based instructions and no inherited MCP integration, prefer `create_agent` with the usual workspace, model, effort, mode and preflight token. In `settings.features.extraArgs` include `{"disable-slash-commands":null,"strict-mcp-config":null}` by merging these keys with the worker’s existing arguments and settings. Give the worker readable paths to the assigned skills. Keep native invocation if the assignment depends on a skill’s hooks or commands. For a task that needs an external server, supply only the assigned servers in an authorized per-run MCP config where supported. Strict MCP configuration can still include servers explicitly supplied by Paseo or required by host policy. Keep the coordinator's orchestration access.
- **Codex.** On a dedicated worker launch that accepts Codex config, an override such as `-c 'skills.max_context_tokens=512'` caps the advertised skill list for that session. For configured MCP servers, use `enabled = false` to turn off an unneeded server or `enabled_tools` to restrict a needed one. Plugin-bundled servers have their own plugin-scoped settings. A shorter catalog changes context use, not authorization.
- **Pi.** When controlling the native Pi arguments, use `--no-skills` plus repeatable `--skill <path>` for the assignment. `--no-mcp` disables built-in MCP. A replacement MCP extension needs its own restriction. Preserve extensions required by the host.

Paseo 0.18.2's `run` CLI does not forward arbitrary native flags. Its Codex and Pi `create_agent` feature schemas do not expose these catalog switches. On a managed worker without a suitable per-run control, keep the assignment narrow and record inherited exposure as unverified. If the requester requires a hard allowlist, use a verified scoped launch or report the missing control before sending the substantive assignment.

For a hard limit, compare the worker's effective inventory (including deferred tools) with the requested list. Keep only the counts and unexpected names in the run record. An unused tool or a worker's promise proves only behavior. For a token comparison, reuse the same brief and model and measure startup input separately from later skill reads.
