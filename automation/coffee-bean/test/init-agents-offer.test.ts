import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { initAgentsCommand } from "../src/intake-task/init-agents-offer.ts";

const cli = fileURLToPath(
  new URL("../skills/intake-task/scripts/repo-config.mjs", import.meta.url),
);
const route = { provider: "", model: "m1", effort: "high" };

test("init-agents runs with the coordinator's harness, model and effort", () => {
  const [claude, claudeArgs] = initAgentsCommand(
    { ...route, harness: "claude", provider: "claude" },
    "/repo",
    "/cb/skills/init-agents/SKILL.md",
  );
  assert.equal(claude, "claude");
  assert.deepEqual(claudeArgs.slice(2), [
    "--model",
    "m1",
    "--effort",
    "high",
    "--permission-mode",
    "auto",
    "--add-dir",
    "/cb/skills/init-agents",
  ]);
  assert.match(claudeArgs[1], /Read its SKILL\.md from \/cb\/skills\/init-agents\/SKILL\.md/);

  const [codex, codexArgs] = initAgentsCommand(
    { ...route, harness: "codex", provider: "codex", effort: "max" },
    "/repo",
  );
  assert.equal(codex, "codex");
  assert.deepEqual(codexArgs.slice(0, 7), [
    "exec",
    "--ephemeral",
    "--sandbox",
    "workspace-write",
    "--skip-git-repo-check",
    "--cd",
    "/repo",
  ]);
  assert.deepEqual(codexArgs.slice(7, 11), ["-m", "m1", "-c", 'model_reasoning_effort="xhigh"']);

  const [pi, piArgs] = initAgentsCommand(
    { ...route, harness: "pi", provider: "openai-codex" },
    "/repo",
    "/cb/skills/init-agents/SKILL.md",
  );
  assert.equal(pi, "pi");
  assert.deepEqual(piArgs.slice(0, 7), [
    "--print",
    "--model",
    "openai-codex/m1",
    "--thinking",
    "high",
    "--skill",
    "/cb/skills/init-agents",
  ]);
});

test("bean onboard runs init-agents only when asked and checks the result", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coffee-bean-onboard-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const repo = join(dir, "product");
  const bin = join(dir, "bin");
  const calls = join(dir, "claude-calls");
  mkdirSync(repo);
  mkdirSync(bin);
  execFileSync("git", ["init", "-q", repo]);
  writeFileSync(
    join(bin, "claude"),
    `#!/bin/sh\necho "$*" >> "${calls}"\n[ -n "$MISSING_GUIDE" ] || printf '# Guide\\n' > AGENTS.md\n`,
  );
  chmodSync(join(bin, "claude"), 0o755);
  const env = { ...process.env, PATH: [bin, process.env.PATH].join(delimiter) };
  const onboard = (...args: string[]) =>
    spawnSync(process.execPath, [cli, "onboard", "--preset", "claude", ...args], {
      cwd: repo,
      env,
      encoding: "utf8",
    });

  const plain = onboard();
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /no AGENTS\.md yet\. Rerun with --init-agents to create it\./);
  assert.equal(existsSync(calls), false);
  assert.equal(existsSync(join(repo, "AGENTS.md")), false);

  const missing = spawnSync(
    process.execPath,
    [cli, "onboard", "--preset", "claude", "--init-agents"],
    {
      cwd: repo,
      env: { ...env, MISSING_GUIDE: "1" },
      encoding: "utf8",
    },
  );
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /did not leave a non-empty AGENTS\.md/);

  const created = onboard("--init-agents");
  assert.equal(created.status, 0, created.stderr);
  assert.match(created.stdout, /Instruction files: .*AGENTS\.md/);
  assert.match(readFileSync(calls, "utf8"), /^-p Use \$init-agents\./m);
  assert.match(
    readFileSync(calls, "utf8"),
    /--model claude-sonnet-5-5 --effort \S+ --permission-mode auto --add-dir \S+init-agents$/m,
  );

  writeFileSync(join(repo, "AGENTS.md"), "Hand-written rule\n");
  const existing = onboard();
  assert.equal(existing.status, 0, existing.stderr);
  assert.match(existing.stdout, /AGENTS\.md found\. Rerun with --init-agents to enhance it\./);
  assert.equal(readFileSync(join(repo, "AGENTS.md"), "utf8"), "Hand-written rule\n");
});
