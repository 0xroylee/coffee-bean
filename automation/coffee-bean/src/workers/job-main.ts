import { readFileSync, realpathSync } from "node:fs";
import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import { listJobs, resumeJob, sendJob, startJob, statusJob } from "./jobs.ts";
import { Refused } from "./runtime.ts";
import type { JobView } from "./store.ts";

const usage = `Usage:
  skill-mono job start --key KEY --brief FILE [--checkout DIR] [--backend paseo|herdr] [--pane ID]
  skill-mono job send JOB --key KEY PROMPT
  skill-mono job status JOB
  skill-mono job resume JOB
  skill-mono job list [--checkout DIR] [--scope LARK_GROUP_DIRECTORY]
Add --json for structured output.`;

function display(view: JobView) {
  const op = view.operation;
  return [
    `${view.id}  ${view.owner}  ${view.target ?? "unbound"}  ${view.status}`,
    ...(op ? [`operation ${op.seq} ${op.state}${op.input ? " · receipt " + op.input : ""}`] : []),
    ...(op?.failure || view.reason ? [op?.failure ?? view.reason] : []),
    ...(view.observedAt ? ["observed " + view.observedAt] : []),
    ...(view.lastObservation
      ? [`last saved ${view.lastObservation.status} · ${view.lastObservation.at}`]
      : []),
    ["actions", ...view.actions].join(" "),
  ].join("\n");
}

const [action, ...args] = process.argv.slice(2);
const structured = args.includes("--json");
try {
  if (!action || action === "--help" || action === "-h") console.log(usage);
  else {
    const allowed = {
      start: ["key", "brief", "checkout", "backend", "pane"],
      send: ["key"],
      status: [],
      resume: [],
      list: ["checkout", "scope"],
    } as const;
    if (!Object.hasOwn(allowed, action))
      throw new Refused("Unknown job command.");
    const options = Object.fromEntries(
      allowed[action as keyof typeof allowed].map((name) => [name, { type: "string" as const }]),
    );
    const config: ParseArgsOptionsConfig = {
      ...options, json: { type: "boolean" }, help: { type: "boolean", short: "h" },
    };
    const { values, positionals } = parseArgs({ args, options: config, allowPositionals: true });
    const [id, message] = positionals;
    const value = (key: string) => {
      const entry = values[key];
      return typeof entry === "string" ? entry : undefined;
    };
    if (values.help) console.log(usage);
    else if (action === "list") {
      if (id) throw new Refused("Use job list --checkout DIR to filter jobs.");
      const result = listJobs(value("scope"));
      const checkout = value("checkout");
      const path = checkout && realpathSync(checkout);
      if (path) result.jobs = result.jobs.filter((row) => row.checkout === path);
      console.log(
        structured
          ? JSON.stringify(result)
          : [
              ...result.notices,
              ...result.jobs.map(display),
              ...result.managed.map(
                (row) =>
                  `${row.id}  paseo  ${row.target ?? "unbound"}  ${row.status} · reply in Lark`,
              ),
            ].join("\n") || "No local jobs.",
      );
    } else {
      if (id?.startsWith("lark:")) throw new Refused("This job is managed in its Lark thread.");
      let view: JobView;
      if (action === "start") {
        const key = value("key");
        const brief = value("brief");
        const pane = value("pane");
        const backend = value("backend");
        if (id || !key || !brief) throw new Refused("Pass --key and --brief.");
        if (backend !== undefined && backend !== "herdr" && backend !== "paseo")
          throw new Refused("Unknown backend.");
        view = await startJob({
          key,
          content: readFileSync(brief, "utf8"),
          checkout: value("checkout") ?? process.cwd(),
          ...(backend ? { backend } : {}),
          ...(pane ? { pane } : {}),
        });
      } else if (action === "send") {
        const key = value("key");
        if (!id || !key || !message || positionals.length !== 2)
          throw new Refused("Pass JOB, --key and PROMPT.");
        view = await sendJob(id, key, message);
      } else {
        if (!id || positionals.length !== 1) throw new Refused("Pass a job ID.");
        view = await (action === "status" ? statusJob(id) : resumeJob(id));
      }
      console.log(structured ? JSON.stringify(view) : display(view));
      if (view.status === "refused" || view.operation?.state === "refused") process.exitCode = 3;
      else if (view.operation && view.operation.state !== "completed") process.exitCode = 2;
    }
  }
} catch (cause) {
  const reason = cause instanceof Error ? cause.message : "Local worker operation failed.";
  if (structured) console.log(JSON.stringify({ error: reason }));
  else
    console.error(
      Array.from(reason, (ch) =>
        ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch,
      ).join(""),
    );
  process.exitCode = cause instanceof Refused ? 3 : 1;
}
