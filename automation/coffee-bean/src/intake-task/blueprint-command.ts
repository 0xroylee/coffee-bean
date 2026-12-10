import { parseArgs } from "node:util";
import { workerSettings } from "../workers/runtime.ts";
import { isPreset, routeSupport } from "./blueprint-routes.ts";
import { readProjectConfig, routesForPreview, saveProjectConfig } from "./project-blueprint.ts";

export const blueprintUsage =
  "Usage: bean blueprint init --preset mixed|claude|codex|pi\n       bean blueprint show [--backend paseo|herdr] [--json]";

export function blueprintCommand(repo: string, action: string, args: string[]) {
  if (action === "init") {
    const { values } = parseArgs({ args, options: { preset: { type: "string" } } });
    const preset = values.preset;
    if (!isPreset(preset)) throw new Error(blueprintUsage);
    saveProjectConfig(repo, (config) => ({ ...config, preset }));
    return `Preset ${preset} in .coffee-bean/config.json. Commit the settings to use them in managed delivery.`;
  }
  if (action === "show") {
    const { values } = parseArgs({
      args,
      options: { backend: { type: "string" }, json: { type: "boolean" } },
    });
    const settings = workerSettings();
    const backend = values.backend ?? settings.selected;
    if (backend !== "herdr" && backend !== "paseo") throw new Error(blueprintUsage);
    const config = readProjectConfig(repo);
    const routes = routesForPreview(config);
    const configured = Object.entries(routes ?? {}).map(([role, route]) => ({
      role,
      ...route,
      unavailable: !settings[backend].enabled
        ? `${backend} is disabled in workers.yaml.`
        : routeSupport(backend, route),
    }));
    if (values.json)
      return JSON.stringify({ backend, preset: config.preset ?? null, roles: configured }, null, 2);
    const labels: Record<string, string> = {
      coordinator: "Coordinator",
      coordinatorLong: "Coordinator (long run)",
      plan: "Planner",
      build: "Implementer",
      buildMechanical: "Implementer (mechanical edit)",
      review: "Reviewer",
      reviewConsequential: "Reviewer (consequential review)",
    };
    return [
      `Project preview · ${backend} · ${config.preset ?? "Mixed workflow defaults"}`,
      ...configured.map(({ role, harness, provider, model, effort, unavailable }) =>
        [labels[role] ?? role, harness, provider, model, effort, unavailable]
          .filter(Boolean)
          .join(" · "),
      ),
    ].join("\n");
  }
  throw new Error(blueprintUsage);
}
