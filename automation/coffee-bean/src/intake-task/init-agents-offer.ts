import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { packageRoot } from "../shared/paths.ts";
import type { RoleRoute } from "./blueprint-routes.ts";

const skill = () =>
  join(packageRoot(import.meta.url), "..", "..", "skills", "init-agents", "SKILL.md");

function prompt(skillFile: string) {
  return [
    `Use $init-agents. Read its SKILL.md from ${skillFile}.`,
    "Create the repository instruction files if missing; otherwise enhance them in place and preserve existing instructions and wording.",
    "Only edit AGENTS.md and CLAUDE.md files. Do not commit or push.",
  ].join("\n");
}

/** The headless command that runs init-agents with the project's coordinator route. */
export function initAgentsCommand(route: RoleRoute, repo: string, skillFile = skill()) {
  const text = prompt(skillFile);
  if (route.harness === "claude")
    return [
      "claude",
      [
        "-p",
        text,
        "--model",
        route.model,
        "--effort",
        route.effort,
        // Same mode as Coffee Bean's Claude workers, so it can run the repo's checks.
        "--permission-mode",
        "auto",
        // The skill lives in the Coffee Bean checkout, outside the project.
        "--add-dir",
        dirname(skillFile),
      ],
    ] as const;
  if (route.harness === "codex")
    return [
      "codex",
      [
        "exec",
        "--ephemeral",
        "--sandbox",
        "workspace-write",
        "--skip-git-repo-check",
        "--cd",
        repo,
        // Codex has no "max" reasoning effort; xhigh is its highest.
        "-m",
        route.model,
        "-c",
        `model_reasoning_effort="${route.effort === "max" ? "xhigh" : route.effort}"`,
        text,
      ],
    ] as const;
  return [
    "pi",
    [
      "--print",
      "--model",
      `${route.provider}/${route.model}`,
      "--thinking",
      route.effort,
      "--skill",
      dirname(skillFile),
      text,
    ],
  ] as const;
}

/** Asks before creating or enhancing AGENTS.md; runs init-agents only on a yes. */
export async function offerInitAgents(repo: string, route: RoleRoute, requested: boolean) {
  const guide = join(repo, "AGENTS.md");
  const exists = existsSync(guide);
  let yes = requested;
  if (!requested && process.stdin.isTTY && process.stdout.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
      const answer = await rl.question(
        exists
          ? `Enhance the existing AGENTS.md with init-agents (${route.harness})? [y/N] `
          : `Create AGENTS.md with init-agents (${route.harness})? [y/N] `,
      );
      yes = /^(y|yes)$/i.test(answer.trim());
    } finally {
      rl.close();
    }
  } else if (!requested) {
    console.log(
      exists
        ? "Instruction files: AGENTS.md found. Rerun with --init-agents to enhance it."
        : "Instruction files: no AGENTS.md yet. Rerun with --init-agents to create it.",
    );
  }
  if (!yes) return;
  const [command, args] = initAgentsCommand(route, repo);
  const result = spawnSync(command, args, { cwd: repo, stdio: "inherit" });
  if (result.error || result.status !== 0)
    throw new Error(
      `init-agents failed with ${command} (${result.error?.message ?? result.status}).`,
    );
  if (!existsSync(guide) || !readFileSync(guide, "utf8").trim())
    throw new Error("init-agents did not leave a non-empty AGENTS.md.");
  console.log(`Instruction files: ${guide}`);
}
