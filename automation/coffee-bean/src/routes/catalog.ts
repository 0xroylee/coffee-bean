import { Effect } from "effect";
import { exec } from "../shared/process.ts";
import { isCoordinatorEffort, roleIds } from "./resolve.ts";
import type { ResolvedRoute, RoleId } from "./resolve.ts";
export type Status = "ok" | "provider-unavailable" | "model-not-in-catalog" | "effort-unsupported";
export type Paseo = (args: string[]) => unknown;
export const localPaseo: Paseo = (args) =>
  JSON.parse(Effect.runSync(exec("paseo", args, { timeout: 30000 })));
export function checkRoutes(
  routes: Record<RoleId, ResolvedRoute>,
  paseo: Paseo,
): Record<RoleId, Status> {
  const result = {} as Record<RoleId, Status>;
  for (const id of roleIds) {
    const route = routes[id].route;
    try {
      const diagnostic = paseo(["provider", "diagnostic", route.provider, "--json"]) as Record<
        string,
        unknown
      >;
      if (
        diagnostic.available === false ||
        diagnostic.status === "unavailable" ||
        (typeof diagnostic.diagnostic === "string" &&
          /(?:Status:\s*(?:Unavailable|Error|Loading)|Error:.*not configured)/i.test(
            diagnostic.diagnostic,
          ))
      ) {
        result[id] = "provider-unavailable";
        continue;
      }
      const response = paseo(["provider", "models", route.provider, "--thinking", "--json"]) as any;
      const models = Array.isArray(response) ? response : response.models;
      const model = models?.find((m: any) => (typeof m === "string" ? m : m.id) === route.model);
      if (!model) {
        result[id] = "model-not-in-catalog";
        continue;
      }
      const thinking =
        model.thinkingOptionIds ??
        (Array.isArray(model.thinkingOptions)
          ? model.thinkingOptions
          : typeof model.thinkingOptions === "string"
            ? model.thinkingOptions.split(", ")
            : (model.thinking ?? []));
      result[id] =
        (!id.startsWith("coordinator-") || isCoordinatorEffort(route.effort)) &&
        (route.effort === "none" ||
          thinking.some((v: any) => (typeof v === "string" ? v : v.id) === route.effort))
          ? "ok"
          : "effort-unsupported";
    } catch {
      result[id] = "provider-unavailable";
    }
  }
  return result;
}
