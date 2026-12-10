import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Data, Effect } from "effect";
import { createTextOnce, readJson } from "../shared/files.ts";
import { exec } from "../shared/process.ts";
import { modelListed, paseoMode, paseoModel, roleRoute } from "./blueprint-routes.ts";
import { coordinatorModel } from "./coordinator-route.ts";
import { paseoPiActivity } from "./paseo-pi-activity.ts";
import { deliveryError, initialDeliveryProgram } from "./initial-delivery.ts";

export class DispatchError extends Data.TaggedError("DispatchError")<{
  message: string;
  cause: unknown;
}> {}
export class HandoffPending extends Data.TaggedError("HandoffPending")<{
  message: string;
  cause: unknown;
}> {}
const failure = (cause: unknown) => new DispatchError({ message: (cause as Error).message, cause });
const fail = (message: string) => Effect.fail(failure(new Error(message)));
function read(file: string) {
  return readJson(file).pipe(
    Effect.catchTag("Missing", () => Effect.succeed(undefined)),
    Effect.mapError((error) => failure(error.cause)),
  );
}
// Link complete records into place. Concurrent readers never see a partial JSON file.
function create(file: string, text: string) {
  return createTextOnce(file, text).pipe(Effect.mapError((error) => failure(error.cause)));
}
function createOnce(file: string, value: unknown) {
  return create(file, JSON.stringify(value) + "\n");
}
function paseo(args: string[]) {
  return exec("paseo", args, { timeout: 30_000, maxBuffer: 32 * 1024 * 1024 }).pipe(
    Effect.mapError((error) => failure(error.cause ?? error)),
    Effect.flatMap((stdout) =>
      Effect.try({
        try: () => JSON.parse(stdout.replace(/^Using workspace [^\r\n]+\r?\n/, "")),
        catch: failure,
      }),
    ),
  );
}
function validId(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value !== value.trim())
    throw new Error("Invalid Paseo agent ID.");
  return value;
}
function input() {
  const keys = [
    "repo",
    "issue",
    "revision",
    "route",
    "workspace",
    "run-length",
    "model",
    "effort",
    "settings",
    "state",
    "host",
    "wait-ms",
    "assignment",
    "verified-run",
  ];
  const options: Record<string, { type: "string" | "boolean" }> = Object.fromEntries(
    keys.map((key) => [key, { type: "string" }]),
  );
  options["check-delivery"] = { type: "boolean" };
  const v = parseArgs({ options }).values as Record<string, any>;
  const runLength = v["run-length"];
  const routes = v.settings ? JSON.parse(readFileSync(v.settings, "utf8")).routes : undefined;
  const coordinator = v.settings
    ? roleRoute((runLength === "long" ? routes?.coordinatorLong : undefined) ?? routes?.coordinator)
    : undefined;
  if (coordinator) {
    if (v.model !== undefined || v.effort !== undefined)
      throw new Error("Use the pinned coordinator settings or explicit launch overrides.");
    v.model = paseoModel(coordinator);
    v.effort = coordinator.effort;
  }
  if (runLength !== undefined) {
    const defaultModel = coordinatorModel(runLength);
    v.model ??= defaultModel;
    v.effort ??= "high";
  }
  const sending = v.assignment !== undefined;
  if (
    sending !== (v["verified-run"] !== undefined) ||
    (sending && (!v.assignment || !v["verified-run"] || v["check-delivery"]))
  ) {
    throw new Error("Use --assignment FILE with --verified-run ID, or --check-delivery.");
  }
  for (const key of ["repo", "issue", "revision", "route", "workspace", "model", "effort"]) {
    if (!v[key]?.trim() || v[key] !== v[key].trim()) throw new Error("Missing or invalid --" + key);
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(v.repo) || !/^[1-9][0-9]*$/.test(v.issue))
    throw new Error("Invalid GitHub repo or issue.");
  const waitMs = Number(v["wait-ms"] ?? 35_000);
  if (!Number.isSafeInteger(waitMs) || waitMs < 0) throw new Error("Invalid --wait-ms.");
  return { v, runLength, coordinator, sending, deliveryOnly: sending || v["check-delivery"], waitMs };
}

export const dispatchProgram = Effect.gen(function* () {
  const { v, runLength, coordinator, sending, deliveryOnly, waitMs } = yield* Effect.try({
    try: input,
    catch: failure,
  });
  const key = [v.repo.toLowerCase(), v.issue, v.revision, v.route];
  const hash = createHash("sha256").update(JSON.stringify(key)).digest("hex");
  const root =
    v.state ??
    join(process.env.XDG_STATE_HOME || join(homedir(), ".local/state"), "coffee-bean", "handoffs");
  yield* Effect.try({
    try: () => mkdirSync(root, { recursive: true, mode: 0o700 }),
    catch: failure,
  });
  const claimFile = join(root, hash + ".json");
  const receiptFile = join(root, hash + ".receipt.json");
  const host = v.host || process.env.PASEO_HOST || null;
  const hostArgs = host ? ["--host", host] : [];
  const expected = { key, workspace: v.workspace, host, model: v.model, effort: v.effort };
  if (coordinator && !deliveryOnly && !(yield* read(claimFile))) {
    const catalog = yield* paseo(["provider", "models", coordinator.harness, "--thinking", "--json", ...hostArgs]);
    if (!modelListed(catalog, coordinator))
      return yield* fail(`Unavailable coordinator route: ${coordinator.harness}/${v.model} at ${v.effort}.`);
  }
  const attempt = randomUUID();
  const fresh =
    !deliveryOnly && (yield* createOnce(claimFile, { ...expected, coordinator, runLength, attempt }));
  const claim: any = yield* read(claimFile);
  if (!claim) return yield* fail("Missing coordinator claim.");
  if (JSON.stringify(claim.coordinator) !== JSON.stringify(coordinator))
    return yield* fail("Handoff differs from the pinned coordinator route.");
  if (runLength !== undefined && claim.runLength !== runLength)
    return yield* fail("Handoff differs from the pinned run length.");
  for (const [field, value] of Object.entries(expected)) {
    if (JSON.stringify(claim[field]) !== JSON.stringify(value))
      return yield* fail("Handoff differs from the pinned " + field + ".");
  }
  if (typeof claim.attempt !== "string" || !/^[0-9a-f-]{36}$/.test(claim.attempt))
    return yield* fail("Invalid handoff claim.");
  const title = "coffee-bean/" + claim.attempt + "/coordinator/1";
  const token = "COORD1-" + claim.attempt;
  const handoffFile = join(root, hash + ".handoff.json");
  const prefix = join(root, hash);
  const cached = () =>
    Effect.gen(function* () {
      const receipt: any = yield* read(receiptFile);
      if (receipt === undefined) return undefined;
      if (receipt.attempt !== claim.attempt)
        return yield* fail("Receipt does not match the claim.");
      return yield* Effect.try({ try: () => validId(receipt.runId), catch: failure });
    });
  const delivery = (runId: string, mode: "send" | "resume" | "check") =>
    Effect.gen(function* () {
      const marker: any = yield* read(handoffFile);
      if (!marker || marker.runId !== runId || marker.attempt !== claim.attempt)
        return yield* fail("Invalid handoff owner.");
      if (marker.deliveryVersion !== 1)
        return yield* fail("Legacy handoff: reconcile the existing stage before sending.");
      return yield* initialDeliveryProgram(
        { mode, runId, token, title, prefix, hostArgs, waitMs, assignment: v.assignment },
        {
          ...(coordinator?.harness === "pi" && !host
            ? { nativeActivity: () => paseoPiActivity(runId, { title, workspace: claim.workspace }) }
            : {}),
          read: (file) =>
            read(file).pipe(Effect.mapError((error) => deliveryError(error.cause))) as any,
          createOnce: (file, receipt) =>
            createOnce(file, receipt).pipe(Effect.mapError((error) => deliveryError(error.cause))),
          createTextOnce: (file, text) =>
            create(file, text).pipe(Effect.mapError((error) => deliveryError(error.cause))),
          paseo: (args) => paseo(args).pipe(Effect.mapError((error) => deliveryError(error.cause))),
        },
      ).pipe(Effect.mapError((error) => failure(error.cause)));
    });
  const handoff = (runId: string) =>
    Effect.gen(function* () {
      const owns = yield* createOnce(handoffFile, {
        attempt: claim.attempt,
        runId,
        deliveryVersion: 1,
      });
      const existing: any = !owns ? yield* read(handoffFile) : undefined;
      if (!owns && existing?.deliveryVersion === 1) return yield* delivery(runId, "resume");
      return { runId, title, token, action: owns ? "verify-and-handoff" : "resume" };
    });
  if (deliveryOnly) {
    const runId = yield* cached();
    if (!runId || (sending && runId !== v["verified-run"]))
      return yield* fail("Expected the verified coordinator run ID.");
    return yield* delivery(runId, sending ? "send" : "check");
  }
  const save = (id: unknown) =>
    Effect.gen(function* () {
      const runId = yield* Effect.try({ try: () => validId(id), catch: failure });
      yield* createOnce(receiptFile, { attempt: claim.attempt, runId });
      if ((yield* cached()) !== runId)
        return yield* fail("Conflicting coordinator IDs. Inspect the handoff.");
      return yield* handoff(runId);
    });
  const lookup = () =>
    Effect.gen(function* () {
      const agents: any = yield* paseo(["ls", "--all", "--global", "--json", ...hostArgs]);
      const matches = yield* Effect.try({
        try: () => agents.filter((agent: any) => (agent.title ?? agent.name) === title),
        catch: failure,
      });
      if (matches.length > 1)
        return yield* fail("Multiple coordinators match this attempt. Inspect the handoff.");
      if (matches.length) {
        const agent = matches[0];
        if (agent.workspaceId && agent.workspaceId !== claim.workspace)
          return yield* fail("Coordinator workspace mismatch.");
        return yield* save(agent.id ?? agent.agentId);
      }
      return undefined;
    });
  if (fresh) {
    const response: any = yield* paseo([
      "run",
      "--no-wait",
      "--json",
      ...hostArgs,
      "--workspace",
      claim.workspace,
      "--title",
      title,
      "--provider",
      coordinator?.harness ?? "claude",
      "--model",
      claim.model,
      "--thinking",
      claim.effort,
      ...paseoMode(coordinator?.harness ?? "claude"),
      "Coordinator preflight. Reply exactly READY " +
        token +
        ". Use zero tools. Wait for the assignment.",
    ]).pipe(
      Effect.catch(() =>
        Effect.sync(() => {
          process.stderr.write("Paseo launch receipt unavailable; reconciling the same attempt.\n");
          return undefined;
        }),
      ),
    );
    if (response?.agentId) return yield* save(response.agentId);
  }
  // A slow or dead owner may already have started the coordinator. Never launch on a lookup miss.
  const deadline = Date.now() + waitMs;
  let nextLookup = 0;
  do {
    const runId = yield* cached();
    if (runId) return yield* handoff(runId);
    if (Date.now() >= nextLookup) {
      const found = yield* lookup();
      if (found) return found;
      nextLookup = Date.now() + 2000;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    yield* Effect.sleep(Math.min(100, remaining));
  } while (true);
  const message = "Handoff pending. Retry this same confirmation to reconcile " + title + ".";
  return yield* Effect.fail(new HandoffPending({ message, cause: new Error(message) }));
});
