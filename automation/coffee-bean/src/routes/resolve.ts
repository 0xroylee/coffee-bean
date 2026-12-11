import defaults from "../../skills/intake-task/references/routes.default.json" with { type: "json" };

export const roleIds = [
  "coordinator-short",
  "coordinator-long",
  "plan",
  "plan-specialist",
  "build",
  "build-mechanical",
  "review",
  "grill",
] as const;
export type RoleId = (typeof roleIds)[number];
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export type Route = {
  provider: string;
  model: string;
  effort: Effort;
  mode?: string;
  fast?: boolean;
};
export type RouteSource = "default" | "repo";
export type ResolvedRoute = { route: Route; sources: { [K in keyof Route]?: RouteSource } };
export type RouteLayers = {
  repo?: { models?: Record<string, { model?: string; effort?: string }> };
};
type Defaults = { schemaVersion: number; roles: Record<RoleId, { label: string; route: Route }> };

export function validateDefaults(value: unknown): asserts value is Defaults {
  if (
    !value ||
    typeof value !== "object" ||
    !("roles" in value) ||
    !value.roles ||
    typeof value.roles !== "object"
  ) {
    throw new Error("Invalid route defaults: expected roles.");
  }
  const roles = value.roles as Record<string, unknown>;
  for (const id of roleIds) {
    const entry = roles[id] as { route?: Partial<Route> } | undefined;
    const route = entry?.route;
    if (
      !route ||
      typeof route.provider !== "string" ||
      !route.provider.trim() ||
      typeof route.model !== "string" ||
      !route.model.trim() ||
      !["low", "medium", "high", "xhigh", "max"].includes(route.effort ?? "")
    ) {
      throw new Error(
        `Invalid route defaults for ${id}: expected provider, model and valid effort.`,
      );
    }
  }
}

validateDefaults(defaults);
const validatedDefaults: Defaults = defaults;

export function resolveRoutes(layers: RouteLayers = {}): Record<RoleId, ResolvedRoute> {
  const result = {} as Record<RoleId, ResolvedRoute>;
  for (const id of roleIds) {
    const route = { ...validatedDefaults.roles[id].route };
    const sources: ResolvedRoute["sources"] = {
      provider: "default",
      model: "default",
      effort: "default",
    };
    if (route.mode !== undefined) sources.mode = "default";
    if (route.fast !== undefined) sources.fast = "default";
    const repoRole = id.startsWith("coordinator-") ? "coordinator" : id;
    const override = ["coordinator", "plan", "build", "review"].includes(repoRole)
      ? layers.repo?.models?.[repoRole]
      : undefined;
    if (override?.model !== undefined) {
      route.model = override.model;
      sources.model = "repo";
    }
    if (override?.effort !== undefined) {
      route.effort = override.effort as Effort;
      sources.effort = "repo";
    }
    result[id] = { route, sources };
  }
  return result;
}
