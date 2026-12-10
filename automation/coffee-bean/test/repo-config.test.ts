import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const cli = fileURLToPath(
  new URL("../skills/intake-task/scripts/repo-config.mjs", import.meta.url),
);
const gate = fileURLToPath(
  new URL("../skills/intake-task/scripts/open-reviewed-pr.mjs", import.meta.url),
);
const runtimes = [process.execPath, "node"];
for (const runtime of runtimes) {
  function fixture(t: import("node:test").TestContext) {
    const dir = mkdtempSync(join(tmpdir(), "coffee-bean-test-"));
    t.after(() => rmSync(dir, { force: true, recursive: true }));
    const repo = join(dir, "product");
    mkdirSync(repo);
    const git = (...args: string[]) =>
      execFileSync(
        "git",
        [
          "-C",
          repo,
          "-c",
          "user.name=Fixture",
          "-c",
          "user.email=fixture@example.invalid",
          "-c",
          "commit.gpgsign=false",
          "-c",
          "core.hooksPath=/dev/null",
          ...args,
        ],
        { encoding: "utf8" },
      ).trim();
    git("init", "-q", "--template=");
    function commit() {
      git("add", "-A");
      git("commit", "-qm", "Fixture checkpoint", "--allow-empty");
      return git("rev-parse", "HEAD");
    }
    const folder = join(repo, ".coffee-bean");
    mkdirSync(folder);
    const config = join(folder, "config.json");
    const task = join(dir, "task.json");
    const out = join(dir, "required-checks.json");
    const json = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data));
    json(task, { requiredChecks: [] });
    const args = (base: string) => [
      cli,
      "--repo",
      folder,
      "--base",
      base,
      "--task",
      task,
      "--out",
      out,
    ];
    const run = (...args: string[]) => spawnSync(runtime, args, { encoding: "utf8" });
    return { dir, repo, git, commit, folder, config, task, out, json, args, run };
  }

  test("a pinned Pi preset resolves project and task overrides and survives preset changes", (t) => {
    const f = fixture(t);
    f.json(f.config, { schemaVersion: 1, preset: "pi", models: { build: { effort: "xhigh" } } });
    f.json(f.task, { requiredChecks: ["docs-links"], models: { build: { effort: "medium" } } });
    const base = f.commit();
    const result = f.run(...f.args(base));
    assert.equal(result.status, 0, result.stderr);
    const pin = JSON.parse(result.stdout);
    assert.equal(pin.preset, "pi");
    assert.deepEqual(pin.routes.build, {
      harness: "pi", provider: "openai-codex", model: "gpt-6-luna", effort: "medium",
    });
    assert.deepEqual(pin.required_checks, ["docs-links"]);
    f.json(f.config, { schemaVersion: 1, preset: "codex" });
    const changed = f.commit();
    const replay = f.run(...f.args(base));
    assert.equal(replay.stdout, result.stdout);
    const different = f.run(...f.args(changed));
    assert.notEqual(different.status, 0);
    assert.equal(readFileSync(f.out, "utf8"), result.stdout);
  });

  test("Mixed pins both coordinator routes and preserves other roles on a build override", (t) => {
    const f = fixture(t);
    f.json(f.config, {schemaVersion: 1, preset: "mixed", models: {build: {harness: "pi"}}});
    const result = f.run(...f.args(f.commit()));
    assert.equal(result.status, 0, result.stderr);
    const { routes } = JSON.parse(result.stdout);
    assert.equal(routes.coordinator.model, "claude-sonnet-5-5");
    assert.equal(routes.coordinatorLong.model, "claude-opus-5-5");
    assert.equal(routes.plan.effort, "medium");
    assert.equal(routes.build.harness, "pi");
    assert.equal(routes.buildMechanical, undefined);
    assert.equal(routes.review.harness, "codex");
    assert.equal(routes.reviewConsequential.model, "gpt-6.2-astra");
  });

  test("a repo without settings can explicitly confirm zero checks", { timeout: 30000 }, (t) => {
    const f = fixture(t);
    const base = f.commit();
    const result = f.run(...f.args(base));
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      schemaVersion: 1,
      baseline_commit: base,
      config_blob: null,
      required_checks: [],
      models: {},
    });
    assert.equal(result.stdout, readFileSync(f.out, "utf8"));
  });

  test(
    "pin merges role fields and required checks, and survives a config change and retry",
    { timeout: 30000 },
    async (t) => {
      const f = fixture(t);
      f.json(f.config, {
        schemaVersion: 1,
        requiredChecks: ["unit (linux)", "cli"],
        models: {
          build: { model: "gpt-6.1-terra", effort: "medium" },
          review: { model: "openai-codex/gpt-6.2-sol" },
        },
      });
      const base = f.commit();
      f.json(f.task, { requiredChecks: ["cli", "docs"], models: { build: { effort: "high" } } });
      f.json(f.config, { schemaVersion: 1, requiredChecks: ["different"] });
      const [a, b] = await Promise.all(
        [0, 1].map(() => promisify(execFile)(runtime, f.args(base))),
      );
      assert.equal(a!.stdout, b!.stdout);
      const newer = f.commit();
      assert.equal(f.run(...f.args(base)).stdout, a!.stdout);
      const conflict = f.run(...f.args(newer));
      assert.equal(conflict.status, 1);
      assert.match(conflict.stderr, /already pinned/);
      assert.deepEqual(JSON.parse(readFileSync(f.out, "utf8")), {
        schemaVersion: 1,
        baseline_commit: base,
        config_blob: f.git("rev-parse", base + ":.coffee-bean/config.json"),
        required_checks: ["unit (linux)", "cli", "docs"],
        models: {
          build: { model: "gpt-6.1-terra", effort: "high" },
          review: { model: "openai-codex/gpt-6.2-sol" },
        },
      });
    },
  );

  test(
    "malformed, unsupported and unconfirmed settings fail before any pin",
    { timeout: 30000 },
    (t) => {
      const f = fixture(t);
      for (const config of [
        "{",
        "{}",
        '{"schemaVersion":2}',
        '{"schemaVersion":1,"steps":[]}',
        '{"schemaVersion":1,"models":{"review":{"effort":"turbo"}}}',
        '{"schemaVersion":1,"models":{"build":{"permissions":"all"}}}',
        '{"schemaVersion":1,"models":{"__proto__":{}}}',
        '{"schemaVersion":1,"requiredChecks":[" a"]}',
        '{"schemaVersion":1,"requiredChecks":["unit","unit"]}',
      ]) {
        writeFileSync(f.config, config);
        assert.equal(f.run(...f.args(f.commit())).status, 1, config);
      }
      f.json(f.config, { schemaVersion: 1 });
      const base = f.commit();
      f.json(f.task, {});
      assert.match(f.run(...f.args(base)).stderr, /Missing task.requiredChecks/);
      assert.throws(() => readFileSync(f.out), { code: "ENOENT" });
    },
  );

  test(
    "config and snapshot paths respect the product checkout boundary",
    { timeout: 30000 },
    (t) => {
      const f = fixture(t);
      symlinkSync(f.task, f.config);
      assert.match(f.run(...f.args(f.commit())).stderr, /regular file/);
      unlinkSync(f.config);
      const base = f.commit();
      const inside = f.args(base);
      inside[inside.length - 1] = join(f.repo, "receipt");
      assert.match(f.run(...inside).stderr, /outside/);
      symlinkSync(f.task, f.out);
      assert.equal(f.run(...f.args(base)).status, 1);
      assert.deepEqual(JSON.parse(readFileSync(f.task, "utf8")), { requiredChecks: [] });
    },
  );

  test(
    "publication gates on repo and task checks from the same frozen candidate",
    { timeout: 30000 },
    (t) => {
      const f = fixture(t);
      f.json(f.config, { schemaVersion: 1, requiredChecks: ["unit"] });
      const base = f.commit();
      f.json(f.task, { requiredChecks: ["docs"] });
      assert.equal(f.run(...f.args(base)).status, 0);
      const tree = f.git("write-tree");
      const review = join(f.dir, "review.txt");
      const receipts = join(f.dir, "receipts.json");
      writeFileSync(review, "Reviewed-tree: " + tree + "\nVERDICT: PASS\n");
      const receipt = (id: string, status: string) => ({
        required_check: id,
        baseline_commit: base,
        candidate_tree: tree,
        status,
      });
      const docs = receipt("docs", "PASS");
      for (const [results, status, verdict] of [
        [[docs], 2, "INSUFFICIENT_EVIDENCE"],
        [[docs, { ...receipt("unit", "PASS"), candidate_tree: base }], 2, "INSUFFICIENT_EVIDENCE"],
        [[docs, receipt("unit", "FAIL")], 1, "NEEDS_CHANGES"],
        [[docs, receipt("unit", "PASS")], 0, "PASS"],
      ]) {
        f.json(receipts, results);
        const result = f.run(
          gate,
          "--check-only",
          "--tree",
          tree,
          "--review",
          review,
          "--required-checks",
          f.out,
          "--receipts",
          receipts,
        );
        assert.equal(result.status, status, result.stderr);
        assert.equal(JSON.parse(result.stdout).verdict, verdict);
      }
    },
  );
}
