# Scope a worker's context

At launch, list the skill files and external tools needed for this assignment. Start with zero task-specific MCP servers. Add a named server and its required operations when a check needs them. Keep repo instructions, permissions and the run's required coordination tools. Installation makes a skill discoverable. The assignment determines which instructions to open.

| Role | What to supply |
| --- | --- |
| Coordinator | Current stage reference, run record and Paseo control. Add tracker or forge access for an authorized issue or PR operation. |
| Planner | Confirmed brief, relevant feature-map rows and the acceptance check. Add the design skill for a changed interface or an automation. A model-selection decision alone needs no external integration. |
| Builder or fixer | Accepted unit, owned paths, checks and any skill the implementation calls for. A correction starts with its blockers and changed paths. |
| Reviewer | Frozen evidence and affected checks. Add screenshot instructions for visible changes, or a graph query when a caller is unresolved. The map worker gets its map skill and assigned pages. |

Send references by readable path and open them on demand. On a missing dependency, expand only for the named check within the existing authorization. Carry the same scope to recovery attempts.

## Apply the limit at launch

- **Claude workers in Paseo.** For a worker using file-based instructions and no inherited MCP integration, prefer `create_agent` with the usual workspace, model, effort, mode and preflight token. In `settings.features.extraArgs` include `{"disable-slash-commands":null,"strict-mcp-config":null}` by merging these keys with the worker’s existing arguments and settings. Give the worker readable paths to the assigned skills. Keep native invocation if the assignment depends on a skill’s hooks or commands. For a task that needs an external server, supply only the assigned servers in an authorized per-run MCP config where supported. Strict MCP configuration can still include servers explicitly supplied by Paseo or required by host policy. Keep the coordinator's orchestration access.
- **Codex.** On a dedicated worker launch that accepts Codex config, an override such as `-c 'skills.max_context_tokens=512'` caps the advertised skill list for that session. For configured MCP servers, use `enabled = false` to turn off an unneeded server or `enabled_tools` to restrict a needed one. Plugin-bundled servers have their own plugin-scoped settings. A shorter catalog changes context use, not authorization.
- **Pi.** When controlling the native Pi arguments, use `--no-skills` plus repeatable `--skill <path>` for the assignment. `--no-mcp` disables built-in MCP. A replacement MCP extension needs its own restriction. Preserve extensions required by the host.

Paseo 0.18.2's `run` CLI does not forward arbitrary native flags. Its Codex and Pi `create_agent` feature schemas do not expose these catalog switches. On a managed worker without a suitable per-run control, keep the assignment narrow and record inherited exposure as unverified. If the requester requires a hard allowlist, use a verified scoped launch or report the missing control before sending the substantive assignment.

For a hard limit, compare the worker's effective inventory (including deferred tools) with the requested list. Keep only the counts and unexpected names in the run record. An unused tool or a worker's promise proves only behavior. For a token comparison, reuse the same brief and model and measure startup input separately from later skill reads.
