import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type Message = { type: "user_message" | "assistant_message"; text: string; messageId: string };

const identifier = /^[a-zA-Z0-9_-]+$/;
const envelope =
  /\n\n<paseo-message kind="agent-message" message-id="([a-f0-9-]+)" source-agent-id="[a-f0-9-]+" length="(\d+)"\/>$/u;

function files(root: string, matches: (name: string) => boolean) {
  const result: string[] = [];
  for (const folder of readdirSync(root, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    for (const file of readdirSync(join(root, folder.name), { withFileTypes: true })) {
      if (file.isFile() && matches(file.name)) result.push(join(root, folder.name, file.name));
    }
  }
  return result;
}

/** Local-only fallback for Paseo timelines that omit Pi's user messages. */
export function paseoPiActivity(
  id: string,
  expected: { title: string; workspace?: string; checkout?: string },
): Message[] {
  if (!identifier.test(id)) return [];
  try {
    const agentRoot = join(process.env.PASEO_HOME ?? join(homedir(), ".paseo"), "agents");
    const paths = files(agentRoot, (name) => name === `${id}.json`);
    if (paths.length !== 1) return [];
    const agent = JSON.parse(readFileSync(paths[0]!, "utf8"));
    const session = agent.runtimeInfo?.sessionId;
    if (
      agent.id !== id ||
      agent.provider !== "pi" ||
      agent.title !== expected.title ||
      (expected.workspace && agent.workspaceId !== expected.workspace) ||
      (expected.checkout && agent.cwd !== expected.checkout) ||
      typeof session !== "string" ||
      !identifier.test(session)
    )
      return [];
    const sessionRoot =
      process.env.PI_CODING_AGENT_SESSION_DIR ??
      join(process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi/agent"), "sessions");
    const sessions = files(sessionRoot, (name) => name.endsWith(`_${session}.jsonl`));
    if (sessions.length !== 1) return [];
    const [header, ...entries] = readFileSync(sessions[0]!, "utf8").trimEnd().split("\n");
    const identity = JSON.parse(header ?? "");
    if (identity.type !== "session" || identity.id !== session || identity.cwd !== agent.cwd)
      return [];
    return entries.flatMap((line): Message[] => {
      const entry = JSON.parse(line);
      const role = entry.message?.role;
      if (entry.type !== "message" || (role !== "user" && role !== "assistant")) return [];
      const parts = entry.message.content;
      const text =
        typeof parts === "string"
          ? parts
          : Array.isArray(parts)
            ? parts
                .filter((part) => part.type === "text")
                .map((part) => part.text)
                .join("")
            : "";
      const marker = role === "user" ? envelope.exec(text) : null;
      if (
        marker &&
        marker.index === Number(marker[2]) &&
        marker.index + marker[0].length === text.length
      )
        return [{ type: "user_message", text: text.slice(0, marker.index), messageId: marker[1]! }];
      if (typeof entry.id !== "string" || !entry.id) return [];
      // An assistant tool call or failed turn cannot establish completion.
      if (role === "assistant" && (!text.trim() || entry.message.stopReason !== "stop")) return [];
      return [
        {
          type: role === "user" ? "user_message" : "assistant_message",
          text,
          messageId: `pi:${session}:${entry.id}`,
        },
      ];
    });
  } catch {
    return [];
  }
}
