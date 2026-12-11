import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { emitKeypressEvents, type Key } from "node:readline";
import { parseArgs } from "node:util";
import { packageRoot } from "../shared/paths.ts";
import { workerSettings } from "../workers/runtime.ts";
import {
  harnesses,
  isPreset,
  presetRoutes,
  presets,
  roles,
  roleRoute,
  routeSupport,
  type Preset,
  type RoleRoute,
} from "./blueprint-routes.ts";
import { offerInitAgents } from "./init-agents-offer.ts";
import { readProjectConfig, saveProjectConfig, type ProjectSettings } from "./project-blueprint.ts";

export const onboardUsage = "Usage: bean onboard [--preset mixed|claude|codex|pi] [--init-agents]";
const names = {
  mixed: "Mixed (current workflow)",
  claude: "Claude Code",
  codex: "Codex",
  pi: "Pi",
};
const fields = ["harness", "provider", "model", "effort"] as const;
const efforts = ["low", "medium", "high", "xhigh", "max"];

function chooseProject(initial: ProjectSettings, backend: "paseo" | "herdr", enabled: boolean) {
  const { stdin, stdout } = process;
  const raw = stdin.isRaw;
  const selected = initial.preset;
  let index = isPreset(selected) ? presets.indexOf(selected) : 0;
  let models = { ...initial.models };
  let roleIndex = 0;
  let fieldIndex = 0;
  let screen: "presets" | "roles" | "route" = "presets";
  let draft: RoleRoute | undefined;
  let original: RoleRoute | undefined;
  let reason = "";
  const chosen = () => presets[index]!;
  const wrapIndex = (index: number, delta: number, count: number) =>
    (index + delta + count) % count;

  const preview = () => {
    try {
      const routes = presetRoutes(chosen(), models);
      return [
        `Local backend ${backend}${enabled ? "" : " (disabled)"}`,
        ...(enabled && routeSupport(backend, routes.build)
          ? ["Local jobs require a Pi build route on Herdr."]
          : []),
        ...roles.map((role) => {
          const route = routes[role];
          return `${role.padEnd(13)} ${route.harness} · ${route.provider} · ${route.model} · ${route.effort}`;
        }),
        ...(routes.coordinatorLong && routes.coordinatorLong.model !== routes.coordinator.model
          ? [`long run      ${routes.coordinatorLong.model} · ${routes.coordinatorLong.effort}`]
          : []),
        ...(routes.buildMechanical ? [`mechanical    ${routes.buildMechanical.model}`] : []),
        ...(routes.reviewConsequential
          ? [`broader review ${routes.reviewConsequential.model}`]
          : []),
      ];
    } catch (cause) {
      return [(cause as Error).message];
    }
  };
  const render = () => {
    let lines: string[];
    if (screen === "presets") {
      const choices = presets.map((preset, i) => `${i === index ? "●" : "○"} ${names[preset]}`);
      const detail = preview();
      lines =
        stdout.columns >= 88
          ? Array.from({ length: Math.max(choices.length, detail.length) }, (_, i) =>
              `${(choices[i] ?? "").padEnd(29)}${detail[i] ?? ""}`.trimEnd(),
            )
          : [...choices, "", ...detail];
      lines = [
        "Choose a project preset",
        "",
        ...lines,
        "",
        "↑↓ Select   e Edit role   Enter Save & open Board   Esc Cancel",
      ];
    } else if (screen === "roles") {
      lines = [
        "Edit a role",
        "",
        ...roles.map((role, i) => `${i === roleIndex ? "●" : "○"} ${role}`),
        "",
        "↑↓ Select   Enter Edit   Esc Back",
      ];
    } else {
      lines = [
        `Edit ${roles[roleIndex]}`,
        "",
        ...fields.map(
          (field, i) => `${i === fieldIndex ? "›" : " "} ${field.padEnd(9)} ${draft![field]}`,
        ),
        "",
        "Tab Next field   ←→ Change option   Type model/provider   Ctrl+U Clear",
        "Enter Apply to preview   Esc Back",
      ];
    }
    stdout.write("\x1b[H\x1b[2J" + [...lines, ...(reason ? ["", reason] : [])].join("\r\n"));
  };

  return new Promise<{ preset: Preset; models: ProjectSettings["models"] } | undefined>(
    (resolve) => {
      function close(value?: { preset: Preset; models: ProjectSettings["models"] }) {
        stdin.removeListener("keypress", keypress);
        stdout.removeListener("resize", render);
        process.removeListener("SIGTERM", cancel);
        process.removeListener("SIGINT", cancel);
        stdin.setRawMode(raw);
        stdin.pause();
        stdout.write("\x1b[?25h\x1b[?1049l");
        resolve(value);
      }
      const cancel = () => close();

      function keypress(input: string, key: Key) {
        if (key.ctrl && key.name === "c") return close();
        reason = "";
        const confirm = key.name === "return" || key.name === "enter";
        const delta = key.name === "up" ? -1 : key.name === "down" ? 1 : 0;
        try {
          if (key.name === "escape") {
            if (screen === "presets") return close();
            screen = screen === "route" ? "roles" : "presets";
          } else if (screen === "presets") {
            if (delta) index = wrapIndex(index, delta, presets.length);
            else if (key.name === "e") screen = "roles";
            else if (confirm) {
              presetRoutes(chosen(), models);
              return close({
                preset: chosen(),
                models: Object.keys(models).length ? models : undefined,
              });
            }
          } else if (screen === "roles") {
            if (delta) roleIndex = wrapIndex(roleIndex, delta, roles.length);
            else if (confirm) {
              const role = roles[roleIndex]!;
              // Resolve the selected role independently so another invalid override can be repaired.
              original = presetRoutes(chosen(), { [role]: models[role] ?? {} })[role];
              draft = { ...original };
              fieldIndex = 0;
              screen = "route";
            }
          } else if (draft) {
            const field = fields[fieldIndex]!;
            if (confirm) {
              const updated = roleRoute(draft);
              const role = roles[roleIndex]!;
              const changes = updated.harness !== original?.harness
                ? updated
                : Object.fromEntries(
                    fields
                      .filter((field) =>
                        updated[field] !== original?.[field] ||
                        (field === "model" && updated.provider !== original?.provider),
                      )
                      .map((field) => [field, updated[field]]),
                  );
              if (Object.keys(changes).length)
                models = { ...models, [role]: { ...models[role], ...changes } };
              screen = "presets";
            } else if (key.name === "tab" || delta) {
              fieldIndex = wrapIndex(fieldIndex, delta || (key.shift ? -1 : 1), fields.length);
            } else if (key.name === "left" || key.name === "right") {
              const step = key.name === "left" ? -1 : 1;
              if (field === "harness") {
                const harness =
                  harnesses[wrapIndex(harnesses.indexOf(draft.harness), step, harnesses.length)]!;
                draft = { ...presetRoutes(harness, {})[roles[roleIndex]!] };
              } else if (field === "effort") {
                draft.effort =
                  efforts[wrapIndex(efforts.indexOf(draft.effort), step, efforts.length)]!;
              }
            } else if (field === "provider" || field === "model") {
              if (key.ctrl && key.name === "u") draft[field] = "";
              else if (key.name === "backspace") draft[field] = draft[field].slice(0, -1);
              else if (!key.ctrl && !key.meta && /^[A-Za-z0-9_.:-]+$/.test(input ?? ""))
                draft[field] += input;
            }
          }
        } catch (cause) {
          reason = (cause as Error).message;
        }
        render();
      }

      emitKeypressEvents(stdin);
      stdin.setRawMode(true);
      stdin.on("keypress", keypress);
      stdout.on("resize", render);
      process.once("SIGTERM", cancel);
      process.once("SIGINT", cancel);
      stdin.resume();
      stdout.write("\x1b[?1049h\x1b[?25l");
      render();
    },
  );
}

export async function onboardCommand(repo: string, args: string[]) {
  const { values } = parseArgs({
    args,
    options: { preset: { type: "string" }, "init-agents": { type: "boolean" } },
  });
  const explicit = values.preset;
  if (explicit !== undefined && !isPreset(explicit)) throw new Error(onboardUsage);
  const initial = readProjectConfig(repo);
  if (explicit === undefined && (!process.stdin.isTTY || !process.stdout.isTTY))
    throw new Error("Pass --preset in a non-interactive terminal. " + onboardUsage);
  let choice: { preset: Preset; models: ProjectSettings["models"] } | undefined;
  if (isPreset(explicit)) {
    choice = { preset: explicit, models: initial.models };
  } else {
    const settings = workerSettings();
    choice = await chooseProject(initial, settings.selected, settings[settings.selected].enabled);
  }
  if (!choice) return;
  saveProjectConfig(
    repo,
    (current) => {
      if (JSON.stringify(current) !== JSON.stringify(initial))
        throw new Error("Project settings changed during onboarding. Reopen bean onboard.");
      return {
        ...current,
        preset: choice.preset,
        ...(choice.models ? { models: choice.models } : {}),
      };
    },
    true,
  );
  console.log(
    `Preset ${choice.preset} saved. Commit .coffee-bean/config.json to use it in managed delivery.`,
  );
  const saved = readProjectConfig(repo);
  await offerInitAgents(
    repo,
    presetRoutes(choice.preset, saved.models ?? {}).coordinator,
    values["init-agents"] === true,
  );
  if (explicit === undefined) {
    const board = join(packageRoot(import.meta.url), "lark", "board.mjs");
    const result = spawnSync(process.execPath, [board, "--view", "blueprint"], {
      cwd: repo,
      stdio: "inherit",
    });
    if (result.error || result.status !== 0)
      throw new Error("Onboarding saved. Run bean board to open the diagram.");
  }
}
