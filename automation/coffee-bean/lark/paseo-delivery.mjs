import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkAcceptance } from "../skills/intake-task/scripts/open-reviewed-pr.mjs";
import { coordinatorModel } from "../skills/intake-task/scripts/coordinator-route.mjs";
import { resolveConfig } from "../skills/intake-task/scripts/repo-config.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const skill = resolve(here, "../../../skills/run-paseo-workflow/SKILL.md");
const guide = resolve(here, "../skills/intake-task/references/review-to-pr.md");
const helper = resolve(here, "../skills/intake-task/scripts/dispatch-once.mjs");
const publisher = resolve(
  here,
  "../skills/intake-task/scripts/open-reviewed-pr.mjs",
);
const route = "paseo-review-ready-pr-v1";
const env = () =>
  Object.fromEntries(
    [
      "PATH",
      "HOME",
      "TMPDIR",
      "XDG_CONFIG_HOME",
      "GH_CONFIG_DIR",
      "GH_TOKEN",
      "GITHUB_TOKEN",
      "PASEO_HOST",
      "PASEO_HOME",
      "LANG",
    ].filter((k) => process.env[k]).map((k) => [k, process.env[k]]),
  );
function command(bin, args, cwd) {
  return execFileSync(bin, args, {
    cwd,
    env: { ...env(), GH_PROMPT_DISABLED: "1" },
    encoding: "utf8",
    timeout: 60000,
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
function json(bin, args, cwd) {
  try {
    return JSON.parse(
      command(bin, args, cwd).replace(/^Using workspace [^\r\n]+\r?\n/, ""),
    );
  } catch (e) {
    if (bin === "node" && e.status === 2 && e.stdout) {
      return JSON.parse(String(e.stdout).trim());
    }
    throw e;
  }
}
function once(file, text) {
  try {
    writeFileSync(file, text, { flag: "wx", mode: 0o600 });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    if (readFileSync(file, "utf8") !== text) {
      throw new Error("Pinned job data changed: " + file);
    }
  }
}
function parse(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}
function claim(file) {
  try {
    writeFileSync(file, "claimed\n", { flag: "wx", mode: 0o600 });
    return true;
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  try {
    if (Date.now() - statSync(file).mtimeMs > 120_000) unlinkSync(file);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  return false;
}
function issueNumber(repo, value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    throw new Error("Invalid issue URL");
  }
  const p = u.pathname.split("/");
  if (
    u.origin !== "https://github.com" || u.username || u.password || u.search ||
    u.hash || p.length !== 5 ||
    p.slice(1, 3).join("/").toLowerCase() !== repo.toLowerCase() ||
    p[3] !== "issues" || !/^[1-9]\d*$/.test(p[4])
  ) throw new Error("Issue URL does not match configured repository");
  return p[4];
}
function matchesRepo(remote, repo) {
  return [
    `https://github.com/${repo}`,
    `git@github.com:${repo}`,
    `ssh://git@github.com/${repo}`,
  ].some((x) => remote.replace(/\.git$/, "").toLowerCase() === x.toLowerCase());
}
function claudeEvidence(runId, token, model, effort) {
  const root = join(homedir(), ".paseo", "agents");
  const agents = [];
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (d.isDirectory()) {
      for (
        const f of readdirSync(join(root, d.name))
      ) if (f === runId + ".json") agents.push(join(root, d.name, f));
    }
  }
  if (agents.length !== 1) {
    throw new Error("Coordinator session evidence unavailable");
  }
  const session = parse(agents[0]).runtimeInfo?.sessionId;
  if (typeof session !== "string" || !/^[\w-]+$/.test(session)) {
    throw new Error("Invalid coordinator session");
  }
  const projects = join(homedir(), ".claude", "projects");
  const files = [];
  for (const d of readdirSync(projects, { withFileTypes: true })) {
    if (d.isDirectory()) {
      const f = join(projects, d.name, session + ".jsonl");
      if (existsSync(f)) files.push(f);
    }
  }
  if (files.length !== 1) throw new Error("Coordinator transcript unavailable");
  const rows = readFileSync(files[0], "utf8").trim().split("\n").map(
    JSON.parse,
  );
  const found = rows.filter((x) =>
    x.type === "assistant" && !x.isSidechain &&
    Array.isArray(x.message?.content) &&
    x.message.content.filter((c) => c.type === "text").map((c) => c.text).join(
        "",
      ) === "READY " + token
  );
  if (found.length !== 1) {
    throw new Error("Coordinator READY evidence unavailable");
  }
  const row = found[0];
  const request = rows.filter((x) =>
    x.type === "api-request" && x.id === row.requestRef
  );
  if (
    request.length !== 1 || row.message.model !== model ||
    request[0].params?.output_config?.effort !== effort
  ) throw new Error("Coordinator effective route is unverified");
}
function createPaseoDeliveryWorker({ repo, stateDir }) {
  if (
    !/^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(repo) ||
    [".", ".."].includes(repo.split("/")[1]) || typeof stateDir !== "string" ||
    !stateDir
  ) throw new Error("Invalid delivery configuration");
  const [owner, name] = repo.split("/");
  return {
    async advance(job) {
      const number = issueNumber(repo, job?.issueUrl);
      if (
        ![job.root, job.request, job.accepted].every((x) =>
          typeof x === "string" && x.trim()
        )
      ) throw new Error("Missing confirmed job");
      const dir = resolve(stateDir, owner, name, number),
        checkout = join(dir, "checkout"),
        branch = "codex/coffee-bean-issue-" + number;
      const revision = createHash("sha256").update(
        JSON.stringify([job.root, job.request, job.accepted]),
      ).digest("hex");
      const key = [repo.toLowerCase(), number, revision, route];
      const hash = createHash("sha256").update(JSON.stringify(key)).digest(
        "hex",
      );
      const claimFile = join(dir, "handoffs", hash + ".json");
      const receiptFile = join(dir, "handoffs", hash + ".receipt.json");
      function existingRunValid() {
        if (job.expectedRunId === undefined) return true;
        try {
          const pinned = parse(claimFile), receipt = parse(receiptFile);
          return typeof job.expectedRunId === "string" &&
            !!job.expectedRunId.trim() &&
            job.expectedRunId === job.expectedRunId.trim() &&
            pinned && JSON.stringify(pinned.key) === JSON.stringify(key) &&
            typeof pinned.workspace === "string" && !!pinned.workspace.trim() &&
            pinned.workspace === pinned.workspace.trim() &&
            pinned.host === (process.env.PASEO_HOST || null) &&
            typeof pinned.model === "string" && !!pinned.model.trim() &&
            typeof pinned.effort === "string" && !!pinned.effort.trim() &&
            typeof pinned.attempt === "string" &&
            /^[0-9a-f-]{36}$/.test(pinned.attempt) &&
            receipt && receipt.attempt === pinned.attempt &&
            receipt.runId === job.expectedRunId;
        } catch {
          return false;
        }
      }
      if (!existingRunValid()) {
        return {
          state: "blocked",
          reason:
            "Existing coordinator claim or receipt is unavailable or mismatched.",
        };
      }
      if (job.expectedRunId !== undefined && !existsSync(checkout)) {
        return {
          state: "blocked",
          reason: "Existing coordinator checkout is unavailable.",
        };
      }
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const jobFile = join(dir, "job.json");
      const base = existsSync(jobFile)
        ? parse(jobFile).base
        : json("gh", ["api", "repos/" + repo]).default_branch;
      if (
        typeof base !== "string" || !base || base === branch
      ) throw new Error("Cannot determine the target base branch");
      const cloneClaim = join(dir, "clone.claim");
      if (!existsSync(checkout)) {
        const owner = claim(cloneClaim);
        if (!owner) return { state: "running" };
        try {
          command("gh", [
            "repo",
            "clone",
            repo,
            checkout,
            "--",
            "--branch",
            base,
            "--single-branch",
          ]);
        } catch {
          if (!existsSync(checkout)) {
            throw new Error(
              "Checkout creation outcome is unknown; reconcile the clone claim.",
            );
          }
        }
      }
      if (
        realpathSync(
            command("git", ["rev-parse", "--show-toplevel"], checkout),
          ) !== realpathSync(checkout) ||
        !matchesRepo(
          command("git", ["remote", "get-url", "origin"], checkout),
          repo,
        )
      ) {
        return {
          state: "blocked",
          reason: "Checkout repository does not match this job.",
        };
      }
      let current = command("git", ["branch", "--show-current"], checkout);
      if (current === base && existsSync(cloneClaim)) {
        if (command("git", ["status", "--porcelain"], checkout)) {
          return {
            state: "blocked",
            reason: "New checkout is not clean.",
          };
        }
        command("git", ["switch", "-c", branch], checkout);
        current = branch;
      }
      if (current !== branch) {
        return {
          state: "blocked",
          reason: "Checkout branch does not match this job.",
        };
      }
      const baseline = existsSync(jobFile) ? parse(jobFile).baseline : command(
        "git",
        ["rev-parse", "refs/remotes/origin/" + base],
        checkout,
      );
      const config = { repo, number, revision, base, baseline, branch };
      once(join(dir, "job.json"), JSON.stringify(config) + "\n");
      const settings = resolveConfig(checkout, baseline, {
        requiredChecks: ["confirmed-acceptance"],
      });
      const settingsFile = join(dir, "settings.json");
      once(settingsFile, JSON.stringify(settings) + "\n");
      const requiredFile = join(dir, "required-checks.json");
      if (existsSync(requiredFile)) {
        const pinned = parse(requiredFile);
        if (
          pinned.baseline_commit !== baseline ||
          JSON.stringify(pinned.required_checks) !==
            JSON.stringify(settings.required_checks) ||
          (pinned.config_blob !== undefined &&
            pinned.config_blob !== settings.config_blob)
        ) {
          return {
            state: "blocked",
            reason:
              "Pinned project checks differ from the baseline configuration.",
          };
        }
        if (
          pinned.models === undefined && Object.keys(settings.models).length
        ) {
          return {
            state: "blocked",
            reason: "Pinned project role settings need reconciliation.",
          };
        }
        if (
          pinned.models !== undefined &&
          JSON.stringify(pinned.models) !== JSON.stringify(settings.models)
        ) {
          return {
            state: "blocked",
            reason:
              "Pinned project role settings differ from the baseline configuration.",
          };
        }
      } else {
        once(requiredFile, JSON.stringify(settings) + "\n");
      }
      const pinned = existsSync(claimFile) ? parse(claimFile) : undefined;
      // Replay old launch arguments when resuming a claim from before run-length routing.
      const confirmedLength = /(?:^|\n)Run length: (short|long)\s*$/.exec(job.accepted)?.[1];
      const runLength = pinned && pinned.runLength === undefined ? undefined : confirmedLength;
      const model = settings.models.coordinator?.model ?? coordinatorModel(runLength ?? "short");
      const effort = settings.models.coordinator?.effort ?? "high";
      if (!model.startsWith("claude-")) {
        return {
          state: "blocked",
          reason:
            "The configured coordinator model is unavailable on this route.",
        };
      }
      // dispatch-once owns the claim format. Its key is stable across workspace
      // aliases, so inspect that exact claim before provisioning anything.
      if (existsSync(claimFile)) {
        const expected = {
          key,
          host: process.env.PASEO_HOST || null,
          model,
          effort,
        };
        if (
          !pinned || typeof pinned !== "object" ||
          !Object.entries(expected).every(([k, value]) =>
            JSON.stringify(pinned[k]) === JSON.stringify(value)
          ) || typeof pinned.workspace !== "string" ||
          !pinned.workspace.trim() ||
          pinned.workspace !== pinned.workspace.trim() ||
          typeof pinned.attempt !== "string" ||
          !/^[0-9a-f-]{36}$/.test(pinned.attempt)
        ) {
          return {
            state: "blocked",
            reason: "Invalid or mismatched coordinator claim.",
          };
        }
      }
      function workspaceList() {
        const workspaces = json("paseo", [
          "workspace",
          "ls",
          "--background",
          "--json",
        ]);
        const list = Array.isArray(workspaces)
          ? workspaces
          : workspaces?.workspaces;
        if (!Array.isArray(list)) throw new Error("Workspace list unavailable");
        return list;
      }
      const isLocalCheckout = (w) =>
        w && typeof w === "object" && typeof w.cwd === "string" &&
        resolve(w.cwd) === checkout && w.isolation === "local";
      let list = workspaceList();
      let workspace;
      if (pinned) {
        const records = list.filter((w) =>
          w && w.workspaceId === pinned.workspace
        );
        if (!records.length) return { state: "running" };
        if (records.length !== 1 || !isLocalCheckout(records[0])) {
          return {
            state: "blocked",
            reason:
              "Pinned Paseo workspace does not match the isolated checkout.",
          };
        }
        workspace = pinned.workspace;
      } else {
        let matches = list.filter(isLocalCheckout);
        if (matches.length === 0) {
          const owner = claim(join(dir, "workspace.claim"));
          if (owner) {
            try {
              json("paseo", [
                "workspace",
                "create",
                "--isolation",
                "local",
                "--path",
                checkout,
                "--background",
                "--json",
              ]);
            } catch {}
          }
          list = workspaceList();
          matches = list.filter(isLocalCheckout);
          if (matches.length === 0) return { state: "running" };
        }
        if (
          matches.length !== 1 || typeof matches[0].workspaceId !== "string" ||
          !matches[0].workspaceId.trim() ||
          matches[0].workspaceId !== matches[0].workspaceId.trim()
        ) {
          return {
            state: "blocked",
            reason:
              "Expected exactly one local Paseo workspace for the isolated checkout.",
          };
        }
        workspace = matches[0].workspaceId;
      }
      const args = [
        helper,
        "--repo",
        repo,
        "--issue",
        number,
        "--revision",
        revision,
        "--route",
        route,
        "--workspace",
        workspace,
        ...(runLength ? ["--run-length", runLength] : []),
        "--model",
        model,
        "--effort",
        effort,
        "--state",
        join(dir, "handoffs"),
        "--wait-ms",
        "0",
      ];
      if (!existingRunValid()) {
        return {
          state: "blocked",
          reason:
            "Existing coordinator claim or receipt is unavailable or mismatched.",
        };
      }
      const dispatch = () => json("node", args);
      let handoff = dispatch();
      const runId = handoff.runId;
      if (
        typeof runId !== "string" || !runId || !handoff.token
      ) throw new Error("Missing handoff identity");
      if (handoff.delivery !== "received") {
        const info = json("paseo", ["inspect", runId, "--json"]);
        const logs = json("paseo", ["logs", runId, "--tail", "100", "--json"]);
        const agent = info.agent ?? info;
        if (
          resolve(agent.Cwd ?? agent.cwd ?? "") !== checkout ||
          (agent.Provider ?? agent.provider) !== "claude" ||
          (agent.Model ?? agent.model) !== model ||
          (agent.Thinking ?? agent.thinking ?? agent.thinkingOptionId) !==
            effort ||
          (agent.Mode ?? agent.mode ?? agent.modeId) !== "auto"
        ) throw new Error("Coordinator route or workspace is unverified");
        if (
          (logs.agentId && logs.agentId !== runId) ||
          !Array.isArray(logs.items) || !logs.items.some((x) =>
            x.type === "assistant_message" &&
            x.text === "READY " + handoff.token
          )
        ) {
          return { state: "running", runId };
        }
        claudeEvidence(runId, handoff.token, model, effort);
        const planning = runLength
          ? "Confirmed run length: " + runLength + "."
          : "Classify the confirmed brief at kickoff. If long, apply the in-session model change before detailed planning.";
        const packet =
          `Read ${skill} now and follow its stage references. Follow ${guide} and use ${publisher} to publish. ${planning}\n\nConfirmed issue: ${job.issueUrl}\nRequest: ${job.request}\nAcceptance: ${job.accepted}\n\nAuthorization: implement, test, commit, push the isolated task branch and file the GitHub PR yourself for this confirmed issue; non-merge GitHub writes within that scope are allowed. Do not merge, deploy, change shared branches, or perform live-system calls. Use workspace ${checkout}; base ${base} at ${baseline}; head ${branch}; repository ${repo}. Limit fixes to two rounds. Record an independent reviewer and the frozen tree. Keep required checks independent of results: ${
            join(dir, "required-checks.json")
          } contains the confirmed acceptance check ID; save receipts in ${
            join(dir, "receipts.json")
          } and exact independent review in ${join(dir, "review.txt")}. Save ${
            join(dir, "release.json")
          } as JSON with prUrl, sha, tree, reviewerRunId, implementerRunId once published. Do not report ready without all evidence.\n`;
        const packetFile = join(dir, "assignment.md");
        if (!existsSync(packetFile)) {
          once(
            packetFile,
            packet +
              `\nFollow all required check IDs and role model/effort overrides pinned in ${settingsFile}; map each required check to project evidence before implementation.\n`,
          );
        }
        try {
          handoff = json("node", [
            ...args,
            "--verified-run",
            runId,
            "--assignment",
            join(dir, "assignment.md"),
          ]);
        } catch {
          return { state: "running", runId };
        }
        if (handoff.delivery !== "received") {
          return { state: "running", runId };
        }
      }
      const releaseFile = join(dir, "release.json");
      if (!existsSync(releaseFile)) {
        const info = json("paseo", ["inspect", runId, "--json"]);
        const agent = info.agent ?? info;
        const status = String(agent.Status ?? agent.status ?? "").toLowerCase();
        if (
          (agent.PendingPermissions ?? agent.pendingPermissions ?? []).length
        ) {
          try {
            unlinkSync(join(dir, "idle-since"));
          } catch (e) {
            if (e.code !== "ENOENT") throw e;
          }
          return { state: "running", runId };
        }
        if (["error", "errored", "failed"].includes(status)) {
          return {
            state: "blocked",
            reason: "Coordinator ended with an error.",
            runId,
          };
        }
        if (status === "idle") {
          const log = json("paseo", ["logs", runId, "--tail", "100", "--json"]);
          const items = log.items ?? [];
          const index = items.findIndex((x) =>
            x.type === "user_message" &&
            x.text?.startsWith(
              "Coffee Bean initial assignment " + handoff.token + "\n",
            )
          );
          if (
            index >= 0 &&
            items.slice(index + 1).some((x) =>
              x.type === "assistant_message" && x.text?.trim()
            )
          ) {
            const idleFile = join(dir, "idle-since");
            try {
              writeFileSync(idleFile, String(Date.now()), {
                flag: "wx",
                mode: 0o600,
              });
            } catch (e) {
              if (e.code !== "EEXIST") throw e;
            }
            const since = Number(readFileSync(idleFile, "utf8"));
            if (Number.isFinite(since) && Date.now() - since >= 60_000) {
              return {
                state: "blocked",
                reason:
                  "Coordinator finished without review-ready evidence; inspect its final report.",
                runId,
              };
            }
          }
        } else {
          try {
            unlinkSync(join(dir, "idle-since"));
          } catch (e) {
            if (e.code !== "ENOENT") throw e;
          }
        }
        return { state: "running", runId };
      }
      if (
        !["review.txt", "receipts.json"].every((f) => existsSync(join(dir, f)))
      ) {
        return {
          state: "blocked",
          reason: "Release review or check receipts are missing.",
          runId,
        };
      }
      const release = parse(releaseFile),
        review = readFileSync(join(dir, "review.txt"), "utf8"),
        receipts = parse(join(dir, "receipts.json"));
      if (
        checkAcceptance({
          tree: release.tree,
          review,
          required: parse(join(dir, "required-checks.json")),
          receipts,
        }).verdict !== "PASS"
      ) {
        return {
          state: "blocked",
          reason: "Review or required check evidence does not pass.",
          runId,
        };
      }
      if (
        !/^[0-9a-f]{40}$/.test(release.sha) ||
        typeof release.reviewerRunId !== "string" ||
        typeof release.implementerRunId !== "string" ||
        !release.implementerRunId ||
        release.reviewerRunId === release.implementerRunId ||
        release.reviewerRunId === runId || release.implementerRunId === runId
      ) {
        return {
          state: "blocked",
          reason: "Independent review identity is missing.",
          runId,
        };
      }
      for (
        const [id, role, namePattern] of [
          [
            release.reviewerRunId,
            "review",
            /(?:^|[\s/_-])review(?:er)?(?:[\s/_-]|$)/i,
          ],
          [
            release.implementerRunId,
            "build",
            /(?:^|[\s/_-])(?:build(?:er)?|implement(?:er)?|fix(?:er)?)(?:[\s/_-]|$)/i,
          ],
        ]
      ) {
        const response = json("paseo", ["inspect", id, "--json"]);
        const actor = response.agent ?? response;
        const title = actor.Name ?? actor.name ?? actor.title ?? "";
        const actualId = actor.Id ?? actor.id ?? actor.agentId;
        const roleSettings = settings.models[role] ?? {};
        if (
          actualId !== id ||
          resolve(actor.Cwd ?? actor.cwd ?? "") !== checkout ||
          !namePattern.test(title) ||
          (roleSettings.model &&
            (actor.Model ?? actor.model) !== roleSettings.model) ||
          (roleSettings.effort &&
            (actor.Thinking ?? actor.thinking ?? actor.thinkingOptionId) !==
              roleSettings.effort)
        ) {
          return {
            state: "blocked",
            reason: "Worker identity, workspace or role could not be verified.",
            runId,
          };
        }
      }
      const reviewLog = json("paseo", [
        "logs",
        release.reviewerRunId,
        "--tail",
        "100",
        "--json",
      ]);
      const relevant = Array.isArray(reviewLog.items)
        ? reviewLog.items.filter((item) => {
          if (
            item.type !== "assistant_message" || typeof item.text !== "string"
          ) return false;
          return /^VERDICT:/m.test(item.text);
        })
        : [];
      const latest = relevant.at(-1)?.text;
      const verdicts = typeof latest === "string"
        ? [...latest.matchAll(/^VERDICT:\s*(\S+)\s*$/gm)].map((match) =>
          match[1]
        )
        : [];
      const trees = typeof latest === "string"
        ? [...latest.matchAll(/^Reviewed-tree:\s*(\S+)\s*$/gm)].map((match) =>
          match[1]
        )
        : [];
      if (
        (reviewLog.agentId && reviewLog.agentId !== release.reviewerRunId) ||
        typeof latest !== "string" || trees.length !== 1 ||
        trees[0] !== release.tree ||
        verdicts.length !== 1 || verdicts[0] !== "PASS" ||
        !("\n" + latest.trim() + "\n").includes("\n" + review.trim() + "\n")
      ) {
        return {
          state: "blocked",
          reason: "Independent reviewer report could not be verified.",
          runId,
        };
      }
      let url;
      try {
        url = new URL(release.prUrl);
      } catch {
        return { state: "blocked", reason: "Invalid pull request URL.", runId };
      }
      const parts = url.pathname.split("/");
      if (
        url.origin !== "https://github.com" || url.search || url.hash ||
        parts.length !== 5 ||
        parts.slice(1, 3).join("/").toLowerCase() !== repo.toLowerCase() ||
        parts[3] !== "pull" || !/^[1-9]\d*$/.test(parts[4])
      ) {
        return {
          state: "blocked",
          reason: "Pull request URL is outside the configured repository.",
          runId,
        };
      }
      const pr = json("gh", ["api", "repos/" + repo + "/pulls/" + parts[4]]),
        remote = json("gh", [
          "api",
          "repos/" + repo + "/branches/" + encodeURIComponent(branch),
        ]);
      if (
        pr.state !== "open" || pr.draft !== false ||
        pr.html_url !== release.prUrl || pr.base.ref !== base ||
        pr.base.repo?.full_name?.toLowerCase() !== repo.toLowerCase() ||
        pr.head.ref !== branch ||
        pr.head.repo?.full_name?.toLowerCase() !== repo.toLowerCase() ||
        pr.head.sha !== release.sha || remote.commit?.sha !== release.sha ||
        remote.commit?.commit?.tree?.sha !== release.tree
      ) {
        return {
          state: "blocked",
          reason: "Published PR does not match the reviewed branch and tree.",
          runId,
        };
      }
      const comparison = json("gh", [
        "api",
        "repos/" + repo + "/compare/" + baseline + "..." + release.sha,
      ]);
      if (comparison.status !== "ahead") {
        return {
          state: "blocked",
          reason: "Published commit is not based on the pinned baseline.",
          runId,
        };
      }
      return { state: "review-ready", prUrl: release.prUrl, runId };
    },
  };
}

export function createPaseoDelivery({ repo, stateDir }) {
  if (
    !/^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(repo) ||
    [".", ".."].includes(repo.split("/")[1]) || typeof stateDir !== "string" ||
    !stateDir
  ) throw new Error("Invalid delivery configuration");
  return {
    advance(job) {
      return new Promise((resolvePromise, reject) => {
        const child = spawn(process.execPath, [
          fileURLToPath(import.meta.url),
          "--delivery-worker",
        ], { env: env(), stdio: ["pipe", "pipe", "pipe"] });
        let output = "", errors = "";
        child.stdout.on("data", (chunk) => {
          output += chunk;
        });
        child.stderr.on("data", (chunk) => {
          errors += chunk;
        });
        child.on("error", reject);
        child.on("close", (code) => {
          if (code !== 0) {
            return reject(
              new Error("Delivery worker failed: " + errors.trim()),
            );
          }
          try {
            resolvePromise(JSON.parse(output));
          } catch (e) {
            reject(e);
          }
        });
        child.stdin.end(JSON.stringify({ repo, stateDir, job }));
      });
    },
  };
}
if (
  process.argv[2] === "--delivery-worker" &&
  process.argv[1] === fileURLToPath(import.meta.url)
) {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  try {
    const { repo, stateDir, job } = JSON.parse(input);
    console.log(
      JSON.stringify(
        await createPaseoDeliveryWorker({ repo, stateDir }).advance(job),
      ),
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
