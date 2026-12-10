import { expect, test } from "bun:test";
import { setTimeout as delay } from "node:timers/promises";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import start from "../../workers/herdr-submit.ts";

test("a preset Pi worker refuses submission if its model, provider or effort changed", async () => {
  const directory = mkdtempSync(join(tmpdir(), "cb-"));
  const manifest = join(directory, "worker");
  const session = join(directory, "session.jsonl");
  const identity = { provider: "openai-codex", model: "gpt-6-luna", thinking: "high" };
  const sent: string[] = [];
  const flags: Record<string, string> = {
    "coffee-worker-socket": manifest,
    "coffee-worker-token": "job-token",
    "coffee-worker-session": session,
  };
  const context = {
    model: { provider: identity.provider, id: identity.model },
    thinkingLevel: identity.thinking,
    isIdle: () => true,
    hasPendingMessages: () => false,
    sessionManager: {
      getSessionId: () => "worker-session",
      getSessionFile: () => session,
    },
  };
  let shutdown: (() => void) | undefined;
  start({
    registerFlag() {},
    getFlag: (name) => flags[name],
    on(event, handler) {
      if (event === "session_start") handler(undefined, context);
      else shutdown = () => handler(undefined, context);
    },
    sendUserMessage: (text) => sent.push(text),
  });
  try {
    for (let attempt = 0; attempt < 20 && !existsSync(manifest); attempt++) await delay(10);
    const { endpoint, ...binding } = JSON.parse(readFileSync(manifest, "utf8"));
    const request = (kind: "identify" | "submit") => new Promise<Record<string, unknown>>(
      (resolve, reject) => {
        const socket = createConnection(endpoint);
        let response = "";
        socket.setEncoding("utf8");
        socket.setTimeout(1000, () => socket.destroy(new Error("Pi socket timed out.")));
        socket.on("error", reject);
        socket.on("data", chunk => { response += chunk; });
        socket.on("end", () => resolve(JSON.parse(response)));
        socket.on("connect", () => {
          socket.write(JSON.stringify({
            ...binding, kind, token: "job-token", route: identity, text: "Continue",
          }) + "\n");
        });
      },
    );

    expect(await request("identify")).toMatchObject({ ready: true });
    context.model.id = "gpt-6.2-sol";
    expect(await request("submit")).toHaveProperty("refused");
    context.model.id = identity.model;
    context.model.provider = "changed-provider";
    expect(await request("submit")).toHaveProperty("refused");
    context.model.provider = identity.provider;
    context.thinkingLevel = "low";
    expect(await request("submit")).toHaveProperty("refused");
    expect(sent).toEqual([]);

    context.thinkingLevel = identity.thinking;
    expect(await request("identify")).toMatchObject({ routeVerified: true });
    expect(await request("submit")).toEqual({ submitted: true });
    expect(sent).toEqual(["Continue"]);
  } finally {
    shutdown?.();
    rmSync(directory, { recursive: true, force: true });
  }
});
