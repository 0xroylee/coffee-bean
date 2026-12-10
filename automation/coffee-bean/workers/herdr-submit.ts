import { randomUUID } from "node:crypto";
import { chmodSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createServer } from "node:net";

type PiContext = {
  model: { provider: string; id: string } | undefined;
  thinkingLevel?: string;
  isIdle(): boolean;
  hasPendingMessages(): boolean;
  sessionManager: { getSessionId(): string; getSessionFile(): string | undefined };
};
type Pi = {
  registerFlag(name: string, options: { description: string; type: "string" }): void;
  getFlag(name: string): unknown;
  on(event: "session_start" | "session_shutdown", callback: (event: unknown, ctx: PiContext) => void): void;
  sendUserMessage(text: string): void;
};

// Pi loads this file in the actual worker so lookup and submission share its session.
export default function (pi: Pi) {
  for (const [name, description] of [
    ["coffee-worker-socket", "Private Coffee Bean socket"],
    ["coffee-worker-token", "Coffee Bean launch token"],
    ["coffee-worker-session", "Coffee Bean session file"],
  ] as const) pi.registerFlag(name, { description, type: "string" });
  let active: ReturnType<typeof createServer> | undefined;
  pi.on("session_start", (_event, ctx) => {
    const path = pi.getFlag("coffee-worker-socket");
    const token = pi.getFlag("coffee-worker-token");
    const sessionFile = pi.getFlag("coffee-worker-session");
    const session = ctx.sessionManager.getSessionId();
    if (typeof path !== "string" || typeof token !== "string" ||
        sessionFile !== ctx.sessionManager.getSessionFile()) return;
    const generation = randomUUID();
    const endpoint = join(dirname(path), `p-${generation.slice(0, 12)}.sock`);
    let accepting = false;
    const server = createServer((connection) => {
      connection.setTimeout(2500, () => connection.destroy());
      connection.on("error", () => connection.destroy());
      connection.setEncoding("utf8");
      let input = "";
      connection.on("data", (chunk: string) => {
        input += chunk;
        if (Buffer.byteLength(input) > 80_000) return connection.destroy();
        if (!input.endsWith("\n")) return;
        connection.removeAllListeners("data");
        const reply = (value: object) => connection.end(JSON.stringify(value) + "\n");
        try {
          const request = JSON.parse(input);
          if (!accepting || active !== server || request.token !== token ||
              ctx.sessionManager.getSessionId() !== session ||
              ctx.sessionManager.getSessionFile() !== sessionFile)
            return reply({ refused: "Worker identity changed." });
          const route = request.route;
          if (route && (
            ctx.model?.provider !== route.provider ||
            ctx.model?.id !== route.model ||
            (route.thinking !== undefined && ctx.thinkingLevel !== route.thinking)
          )) return reply({ refused: "Pi worker route differs from the job's pinned route." });
          const ready = ctx.isIdle() && !ctx.hasPendingMessages();
          if (request.kind === "identify")
            return reply({ session, generation, ready, routeVerified: Boolean(route) });
          if (request.kind !== "submit" || request.session !== session || request.generation !== generation)
            return reply({ refused: "Worker identity changed." });
          if (!ready) return reply({ refused: "Pi worker is busy." });
          if (typeof request.text !== "string" || !request.text.trim())
            return reply({ refused: "Empty prompt." });
          pi.sendUserMessage(request.text);
          reply({ submitted: true });
        } catch {
          connection.destroy();
        }
      });
    });
    server.on("error", () => { accepting = false; });
    active = server;
    server.listen(endpoint, () => {
      chmodSync(endpoint, 0o600);
      const temporary = path + "." + generation;
      writeFileSync(temporary, JSON.stringify({ endpoint, generation, session }), {
        mode: 0o600, flag: "wx",
      });
      renameSync(temporary, path);
      accepting = true;
    });
  });
  pi.on("session_shutdown", () => {
    const server = active;
    active = undefined;
    server?.close();
  });
}
