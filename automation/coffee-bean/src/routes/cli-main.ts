import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { Effect } from "effect";
import { pinConfigEffect, resolveRouteSnapshotEffect } from "../intake-task/repo-config.ts";
import { checkRoutes, localPaseo } from "./catalog.ts";
import { validateOverride, roleIds } from "./resolve.ts";
import { verifyRoute } from "./verify/index.ts";
import type { Route, ResolvedRoute, RoleId } from "./resolve.ts";

function readPin(path: string): Record<RoleId, ResolvedRoute> {
  const pin = JSON.parse(readFileSync(path, "utf8"));
  if (!pin.routes || typeof pin.routes !== "object") throw new Error("Invalid routes pin.");
  return pin.routes;
}
try {
  const [command, ...args] = process.argv.slice(2);
  if (command !== "ls" && command !== "pin" && command !== "verify")
    throw new Error("Usage: routes.mjs ls|pin|verify [options]");
  const v = parseArgs({
    args,
    options: {
      repo: { type: "string" },
      base: { type: "string" },
      task: { type: "string" },
      pin: { type: "string" },
      out: { type: "string" },
      json: { type: "boolean" },
      check: { type: "boolean" },
      agent: { type: "string" },
      token: { type: "string" },
      role: { type: "string" },
      provider: { type: "string" },
      model: { type: "string" },
      effort: { type: "string" },
      mode: { type: "string" },
      fast: { type: "boolean" },
    },
  }).values;
  if (command === "verify") {
    const explicit =
      v.provider !== undefined ||
      v.model !== undefined ||
      v.effort !== undefined ||
      v.mode !== undefined ||
      v.fast !== undefined;
    if (
      !v.agent ||
      !v.token ||
      v.repo ||
      v.base ||
      v.task ||
      v.out ||
      v.check ||
      ((v.pin !== undefined || v.role !== undefined) && explicit) ||
      (v.pin !== undefined || v.role !== undefined
        ? !v.pin || !v.role
        : !v.provider || !v.model || !v.effort)
    )
      throw new Error("Invalid verify options.");
    let expected: Route;
    if (v.pin) {
      if (!roleIds.includes(v.role as RoleId)) throw new Error("Invalid route role.");
      expected = readPin(v.pin)[v.role as RoleId]?.route;
    } else
      expected = {
        provider: v.provider!,
        model: v.model!,
        effort: v.effort!,
        ...(v.mode !== undefined ? { mode: v.mode } : {}),
        ...(v.fast !== undefined ? { fast: v.fast } : {}),
      } as Route;
    validateOverride(expected, "route");
    if (!expected.provider || !expected.model || !expected.effort)
      throw new Error("Invalid route.");
    const result = verifyRoute({ agentId: v.agent, token: v.token, expected });
    process.stdout.write(
      v.json
        ? JSON.stringify(result, null, 2) + "\n"
        : `${result.status}${result.reason ? `: ${result.reason}` : ""}${result.missing?.length ? ` (missing: ${[...new Set(result.missing.map((x) => x.field))].join(", ")})` : ""}\n`,
    );
    process.exitCode = result.status === "match" ? 0 : result.status === "mismatch" ? 4 : 2;
  } else {
    if (
      (v.task && v.pin) ||
      (command === "pin" && (!v.out || v.pin || v.check)) ||
      (command === "ls" && v.out)
    )
      throw new Error("Invalid route options.");
    let routes: Record<RoleId, ResolvedRoute>;
    if (v.pin) {
      routes = readPin(v.pin);
    } else {
      const repo = execFileSync(
        "git",
        ["-C", v.repo ?? process.cwd(), "rev-parse", "--show-toplevel"],
        { encoding: "utf8" },
      ).trim();
      const base = execFileSync("git", ["-C", repo, "rev-parse", `${v.base ?? "HEAD"}^{commit}`], {
        encoding: "utf8",
      }).trim();
      const task = v.task ? JSON.parse(readFileSync(v.task, "utf8")) : { requiredChecks: [] };
      const snapshot = Effect.runSync(resolveRouteSnapshotEffect(repo, base, task));
      routes = snapshot.routes;
      if (command === "pin") {
        const bytes = JSON.stringify(snapshot, null, 2) + "\n";
        Effect.runSync(pinConfigEffect(v.out!, bytes, repo));
        process.stdout.write(bytes);
      }
    }
    if (command === "ls") {
      const statuses = v.check ? checkRoutes(routes, localPaseo) : undefined;
      const output = statuses
        ? Object.fromEntries(
            Object.entries(routes).map(([id, item]) => [
              id,
              { ...item, status: statuses[id as RoleId] },
            ]),
          )
        : routes;
      if (v.json) process.stdout.write(JSON.stringify(output, null, 2) + "\n");
      else
        for (const [id, item] of Object.entries(output))
          process.stdout.write(`${id} ${JSON.stringify(item)}\n`);
      if (statuses && Object.values(statuses).some((s) => s !== "ok")) process.exitCode = 3;
    }
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
