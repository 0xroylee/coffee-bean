export const harnesses = ["claude", "codex", "pi"] as const;
type Harness = (typeof harnesses)[number];
export const presets = ["mixed", ...harnesses] as const;
export type Preset = (typeof presets)[number];
export const roles = ["coordinator", "plan", "build", "review"] as const;
export type Role = (typeof roles)[number];
export type RoleRoute = { harness: Harness; provider: string; model: string; effort: string };

export function isHarness(value: unknown): value is Harness {
  return harnesses.some((harness) => harness === value);
}

export function isPreset(value: unknown): value is Preset {
  return presets.some((preset) => preset === value);
}

const mixed: Record<Role, Harness> = {
  coordinator: "claude",
  plan: "claude",
  build: "codex",
  review: "codex",
};

const defaults: Record<Harness, Record<Role, string>> = {
  claude: {
    coordinator: "claude-sonnet-5-5",
    plan: "claude-opus-5-5",
    build: "claude-sonnet-5-5",
    review: "claude-opus-5-5",
  },
  codex: {
    coordinator: "gpt-6.2-sol",
    plan: "gpt-6.2-sol",
    build: "gpt-6.1-terra",
    review: "gpt-6.2-sol",
  },
  pi: {
    coordinator: "gpt-6.2-sol",
    plan: "gpt-6.1-sol",
    build: "gpt-6-luna",
    review: "gpt-6.2-sol",
  },
};
const providerFor = (harness: Harness) => (harness === "pi" ? "openai-codex" : harness);
const identifier = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/;
const efforts = ["low", "medium", "high", "xhigh", "max"];

export function roleRoute(value: unknown): RoleRoute {
  if (typeof value !== "object" || value === null) throw new Error("Missing role route.");
  const { harness, provider, model, effort } = value as Record<string, unknown>;
  if (
    !isHarness(harness) ||
    typeof provider !== "string" ||
    !identifier.test(provider) ||
    typeof model !== "string" ||
    !identifier.test(model) ||
    typeof effort !== "string" ||
    !efforts.includes(effort) ||
    (harness !== "pi" && provider !== providerFor(harness))
  )
    throw new Error("Invalid harness, provider, model or effort.");
  return { harness, provider, model, effort };
}

export function presetRoutes(preset: Preset, models: Record<string, Record<string, string>>) {
  const resolve = (role: Role, long = false) => {
    const overrides = models[role] ?? {};
    const harness = overrides.harness ?? (preset === "mixed" ? mixed[role] : preset);
    if (!isHarness(harness)) throw new Error(`Unknown harness for ${role}.`);
    const model =
      overrides.model ??
      (long && harness === "claude" ? "claude-opus-5-5" : defaults[harness][role]);
    const [qualifiedProvider, bareModel] = model.includes("/")
      ? model.split("/")
      : [undefined, model];
    const provider = overrides.provider ?? qualifiedProvider ?? providerFor(harness);
    if (qualifiedProvider && qualifiedProvider !== provider)
      throw new Error(`Conflicting providers for ${role}.`);
    if (provider !== providerFor(harness) && !overrides.model)
      throw new Error(`Set the model for the selected provider in ${role}.`);
    const effort =
      overrides.effort ??
      (preset === "mixed" && role === "plan" && harness === "claude" ? "medium" : "high");
    return roleRoute({ harness, provider, model: bareModel, effort });
  };
  const unpinned = (role: Role) =>
    !models[role]?.harness && !models[role]?.provider && !models[role]?.model;
  const build = resolve("build");
  const review = resolve("review");
  return {
    coordinator: resolve("coordinator"),
    ...(preset === "mixed" ? { coordinatorLong: resolve("coordinator", true) } : {}),
    plan: resolve("plan"),
    build,
    review,
    ...(preset === "mixed" && unpinned("build")
      ? { buildMechanical: { ...build, model: "gpt-6-luna" } }
      : {}),
    ...(preset === "mixed" && unpinned("review")
      ? { reviewConsequential: { ...review, model: "gpt-6.2-astra" } }
      : {}),
  };
}

export function routeSupport(backend: "paseo" | "herdr", route: RoleRoute) {
  if (backend === "herdr" && route.harness !== "pi")
    return "Herdr local jobs require the Pi harness.";
  return null;
}

export function paseoModel(route: RoleRoute) {
  return route.harness === "pi" ? `${route.provider}/${route.model}` : route.model;
}

export function paseoMode(harness: Harness) {
  if (harness === "claude") return ["--mode", "auto"];
  if (harness === "codex") return ["--mode", "auto-review"];
  return [];
}

export function modelListed(catalog: unknown, route: RoleRoute) {
  return (
    Array.isArray(catalog) &&
    catalog.some(
      (entry) =>
        entry?.id === paseoModel(route) &&
        Array.isArray(entry.thinkingOptionIds) &&
        entry.thinkingOptionIds.includes(route.effort),
    )
  );
}
