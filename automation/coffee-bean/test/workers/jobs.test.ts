import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openJobs, readJobs } from "../../src/workers/store.ts";
import type { Binding, Runtime } from "../../src/workers/runtime.ts";

const paseo: Runtime = { backend: "paseo", enabled: true, host: null, provider: "pi" };

test("replayed start and send keys reuse durable claims across controllers and backend defaults", () => {
  const directory = mkdtempSync(join(tmpdir(), "coffee-claims-"));
  const state = join(directory, "state");
  const first = openJobs(state);
  const second = openJobs(state);
  try {
    const input = {
      checkout: directory,
      key: "task",
      content: "brief",
      runtime: paseo,
      explicitBackend: undefined,
      pane: undefined,
    };
    const one = first.start(input);
    const two = second.start({
      ...input,
      runtime: {
        backend: "herdr",
        enabled: false,
        configRoot: directory,
        session: "job-test",
        provider: "pi",
        model: "model",
        tools: [],
        startTimeoutMs: 1000,
      },
    });
    expect(two.id).toBe(one.id);
    expect(two.runtime.backend).toBe("paseo");
    expect(() => second.start({ ...input, content: "changed" })).toThrow(/different job/);
    expect(first.pinLaunch(one.id)).toBe(true);
    expect(second.pinLaunch(one.id)).toBe(false);

    const binding: Binding = { target: "agent", session: null, generation: null, endpoint: null };
    first.bind(one.id, binding);
    expect(first.pinSubmit(one.id, 1, binding)).toBe(true);
    first.unknownOperation(one.id, 1);
    expect(second.pinSubmit(one.id, 1, binding)).toBe(false);
    expect(() => second.reserve(one.id, "follow", "continue")).toThrow(/still pending/);
    second.receipt(one.id, 1, { input: "native-input", output: "native-output" });

    const later = second.reserve(one.id, "follow", "continue");
    expect(later.seq).toBe(2);
    expect(first.reserve(one.id, "follow", "continue").seq).toBe(2);
    expect(() => first.reserve(one.id, "follow", "changed")).toThrow(/different prompt/);
    expect(first.pinSubmit(one.id, 2, binding)).toBe(true);
    expect(second.pinSubmit(one.id, 2, binding)).toBe(false);
    expect(readJobs(state).jobs[0]?.operation?.state).toBe("submitting");
  } finally {
    second.close();
    first.close();
    rmSync(directory, { recursive: true });
  }
});

test("a claimed operation cannot submit using a stale worker generation", () => {
  const directory = mkdtempSync(join(tmpdir(), "coffee-bindings-"));
  const store = openJobs(directory);
  try {
    const job = store.start({
      checkout: directory,
      key: "task",
      content: "brief",
      runtime: paseo,
      explicitBackend: "paseo",
      pane: undefined,
    });
    const first = {
      target: "pane",
      session: "session",
      generation: "first",
      endpoint: "/private/a.sock",
    };
    const next = { ...first, generation: "next", endpoint: "/private/b.sock" };
    expect(store.pinLaunch(job.id)).toBe(true);
    store.bind(job.id, first);
    expect(store.rebind(job.id, first, next)).toBe(true);
    expect(store.pinSubmit(job.id, 1, first)).toBe(false);
    expect(store.pinSubmit(job.id, 1, next)).toBe(true);
    expect(() => store.rebind(job.id, next, first)).toThrow(/last submitted prompt/);
  } finally {
    store.close();
    rmSync(directory, { recursive: true });
  }
});

test("the read-only job view keeps an unreadable database intact", () => {
  const directory = mkdtempSync(join(tmpdir(), "coffee-unreadable-"));
  const file = join(directory, "jobs.sqlite");
  const bytes = "not a database";
  writeFileSync(file, bytes, { mode: 0o600 });
  try {
    expect(() => readJobs(directory)).toThrow();
    expect(readFileSync(file, "utf8")).toBe(bytes);
  } finally {
    rmSync(directory, { recursive: true });
  }
});
