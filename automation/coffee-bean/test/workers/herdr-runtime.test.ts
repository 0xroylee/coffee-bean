import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { herdrRuntime } from "../../src/workers/herdr-runtime.ts";
import { workerSettings } from "../../src/workers/runtime.ts";
import { openJobs } from "../../src/workers/store.ts";

const cases = [
  {
    name: "forwards only the configured Pi tools",
    tools: ["read", "grep", "ls", "find"],
    expected: ["--tools", "read,grep,ls,find"],
  },
  { name: "disables all Pi tools for an empty allowlist", tools: [], expected: ["--no-tools"] },
] as const;

for (const { name, tools, expected } of cases) {
  test(name, async () => {
    const directory = realpathSync(mkdtempSync(join(tmpdir(), "coffee-herdr-tools-")));
    const config = join(directory, "workers.yaml");
    const captured = join(directory, "herdr-args.json");
    const extensions = join(directory, "extensions");
    const environment = {
      PATH: [directory, process.env.PATH].filter(Boolean).join(delimiter),
      TMPDIR: directory,
      COFFEE_WORKER_CONFIG: config,
      COFFEE_WORKER_ASSETS: fileURLToPath(new URL("../../workers/", import.meta.url)),
      PI_CODING_AGENT_DIR: directory,
      XDG_CONFIG_HOME: directory,
      HERDR_SOCKET_PATH: undefined,
      HERDR_CLIENT_SOCKET_PATH: undefined,
    };
    const original = Object.keys(environment).map((key) => [key, process.env[key]] as const);

    try {
      mkdirSync(extensions);
      writeFileSync(join(extensions, "herdr-agent-state.ts"), "");
      writeFileSync(
        config,
        `schemaVersion: 1
backends:
  herdr:
    enabled: true
    provider: openai-codex
    model: fixture-model
    tools: ${JSON.stringify(tools)}
`,
      );
      writeFileSync(
        join(directory, "pi"),
        '#!/bin/sh\n[ "$1" = --version ] || exit 1\nprintf "1.7.0\\n"\n',
        {
          mode: 0o700,
        },
      );
      writeFileSync(
        join(directory, "herdr"),
        `#!/usr/bin/env node
const args = process.argv.slice(2);
const [group, action, pane] = args.slice(2);
if (args[0] === "--version") {
  console.log("herdr 0.9.0");
} else if (group === "agent" && action === "list") {
  console.log(JSON.stringify({ result: { agents: [] } }));
} else if (group === "pane" && action === "get" && pane === "fixture-pane") {
  const cwd = process.cwd();
  console.log(JSON.stringify({ result: { pane: { cwd, foreground_cwd: cwd } } }));
} else if (group === "agent" && action === "start") {
  require("node:fs").writeFileSync(${JSON.stringify(captured)}, JSON.stringify(args));
  console.log("{}");
} else {
  throw new Error("Unexpected Herdr command: " + args.join(" "));
}
`,
        { mode: 0o700 },
      );

      for (const [key, value] of Object.entries(environment)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }

      const store = openJobs(join(directory, "state"));
      try {
        const job = store.start({
          checkout: directory,
          key: "tool-allowlist",
          content: "Check the Pi tool allowlist.",
          runtime: workerSettings().herdr,
          explicitBackend: "herdr",
          pane: "fixture-pane",
        });
        await herdrRuntime.launch(job);
      } finally {
        store.close();
      }

      const args: string[] = JSON.parse(readFileSync(captured, "utf8"));
      const separator = args.indexOf("--");
      expect(separator).toBeGreaterThan(0);
      const piArgs = args.slice(separator + 1);
      expect(piArgs).toEqual(
        expect.arrayContaining(["--no-mcp", "--no-extensions", "--no-skills"]),
      );
      expect(piArgs.filter((arg) => arg === "--tools" || arg === "--no-tools")).toEqual([
        expected[0],
      ]);
      const toolFlag = piArgs.indexOf(expected[0]);
      expect(piArgs.slice(toolFlag, toolFlag + expected.length)).toEqual([...expected]);
    } finally {
      for (const [key, value] of original) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
