import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { Effect } from "effect";
import { pinConfigEffect, resolveRouteSnapshotEffect } from "../intake-task/repo-config.ts";
import { checkRoutes, localPaseo } from "./catalog.ts";
import type { ResolvedRoute, RoleId } from "./resolve.ts";

try {
  const [command, ...args] = process.argv.slice(2);
  if (command !== "ls" && command !== "pin") throw new Error("Usage: routes.mjs ls|pin [options]");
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
    },
  }).values;
  if (
    (v.task && v.pin) ||
    (command === "pin" && (!v.out || v.pin || v.check)) ||
    (command === "ls" && v.out)
  )
    throw new Error("Invalid route options.");
  let routes: Record<RoleId, ResolvedRoute>;
  if (v.pin) {
    const pin = JSON.parse(readFileSync(v.pin, "utf8"));
    routes = pin.routes;
    if (!routes) throw new Error("Invalid routes pin.");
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
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
