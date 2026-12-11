import { loadHostSnapshot } from "../routes/host.ts";
import { resolveRoutes, billingFor } from "../routes/resolve.ts";
import type { RouteLayer, ResolvedRoute, RoleId } from "../routes/resolve.ts";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { Data, Effect } from "effect";
import { pinSync } from "../shared/files.ts";
import { exec } from "../shared/process.ts";
import { runLegacy } from "./compat.ts";
import { intakeSkillDir } from "./resources.ts";

type Rule = {
  $ref?: string;
  const?: unknown;
  enum?: unknown[];
  type?: string;
  pattern?: string;
  items?: Rule;
  minProperties?: number;
  required?: string[];
  properties?: Record<string, Rule>;
};
type Schema = Rule & { $defs: Record<string, Rule>; properties: Record<string, Rule> };
type Settings = {
  schemaVersion?: number;
  requiredChecks?: string[];
  models?: Record<string, Record<string, string>>;
  routes?: RouteLayer;
};
export type Task = {
  requiredChecks: string[];
  models?: Record<string, Record<string, string>>;
  routes?: RouteLayer;
};
const configPath = ".coffee-bean/config.json";

function validate(value: unknown, rule: Rule, where: string, schema: Schema): void {
  if (rule.$ref?.startsWith("#/$defs/")) return validate(value, schema.$defs[rule.$ref.slice(8)]!, where, schema);
  if (Object.hasOwn(rule, "const") && value !== rule.const)
    throw new Error(`${where} must be ${rule.const}.`);
  if (rule.enum && !rule.enum.includes(value))
    throw new Error(`Invalid ${where}; expected ${rule.enum.join(", ")}.`);
  if (
    rule.type === "string" &&
    (typeof value !== "string" || !new RegExp(rule.pattern!, "u").test(value))
  ) {
    throw new Error(`Invalid identifier at ${where}.`);
  }
  if (rule.type === "boolean" && typeof value !== "boolean") throw new Error(`Invalid ${where}.`);
  if (rule.type === "array") {
    if (!Array.isArray(value) || new Set(value).size !== value.length) {
      throw new Error(`${where} must be a list of unique IDs.`);
    }
    value.forEach((item, index) => validate(item, rule.items!, `${where}[${index}]`, schema));
  }
  if (rule.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error(`${where} must be an object.`);
    if (Object.keys(value).length < (rule.minProperties ?? 0))
      throw new Error(`${where} is empty.`);
    for (const key of rule.required ?? []) {
      if (!Object.hasOwn(value, key)) throw new Error(`Missing ${where}.${key}.`);
    }
    for (const [key, item] of Object.entries(value)) {
      if (!Object.hasOwn(rule.properties!, key)) throw new Error(`Unknown field ${where}.${key}.`);
      validate(item, rule.properties![key]!, `${where}.${key}`, schema);
    }
  }
}

export class ConfigInvalid extends Data.TaggedError("ConfigInvalid")<{
  message: string;
  cause: unknown;
}> {}
export class ConfigIO extends Data.TaggedError("ConfigIO")<{ message: string; cause: unknown }> {}
export class PinConflict extends Data.TaggedError("PinConflict")<{
  message: string;
  cause: unknown;
}> {}
const invalid = (cause: unknown) => new ConfigInvalid({ message: (cause as Error).message, cause });
const io = (cause: unknown) => new ConfigIO({ message: (cause as Error).message, cause });

function gitEnv() {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1" };
  for (const key of [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_COMMON_DIR",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  ])
    delete env[key];
  return env;
}
function git(repo: string, ...args: string[]) {
  return exec("git", ["-C", repo, ...args], { env: gitEnv() }).pipe(
    Effect.map((value) => value.trimEnd()),
    Effect.mapError((error) => io(error.cause ?? error)),
  );
}
export const resolveConfigEffect = (repo: string, base: string, task: Task, runGit = git) =>
  Effect.gen(function* () {
    const schema = yield* Effect.try({
      try: () =>
        JSON.parse(
          readFileSync(join(intakeSkillDir(), "references/repo-config.schema.json"), "utf8"),
        ) as Schema,
      catch: io,
    });
    if (
      !/^[0-9a-f]{40}$/.test(base) ||
      (yield* runGit(repo, "cat-file", "-t", base)) !== "commit"
    ) {
      return yield* Effect.fail(invalid(new Error("Supply the full baseline commit SHA.")));
    }
    // Reading Git blobs binds settings to the confirmed revision and never follows worktree
    // symlinks.
    const parent = yield* runGit(repo, "ls-tree", base, "--", ".coffee-bean");
    if (parent && !parent.startsWith("040000 tree ")) {
      return yield* Effect.fail(
        invalid(new Error(".coffee-bean must be a directory at the baseline.")),
      );
    }
    const entry = yield* runGit(repo, "ls-tree", base, "--", configPath);
    let config: Settings = { schemaVersion: 1 };
    let blob: string | null = null;
    if (entry) {
      const match = /^100(?:644|755) blob ([0-9a-f]{40})\t\.coffee-bean\/config\.json$/.exec(entry);
      if (!match)
        return yield* Effect.fail(
          invalid(new Error(`${configPath} must be a regular file at the baseline.`)),
        );
      blob = match[1]!;
      const contents = yield* runGit(repo, "cat-file", "blob", blob);
      config = yield* Effect.try({ try: () => JSON.parse(contents) as Settings, catch: invalid });
      const selectedSchema = yield* Effect.try({
        try: () =>
          config.schemaVersion === 2
            ? (JSON.parse(
                readFileSync(
                  join(intakeSkillDir(), "references/repo-config.v2.schema.json"),
                  "utf8",
                ),
              ) as Schema)
            : schema,
        catch: io,
      });
      yield* Effect.try({
        try: () => validate(config, selectedSchema, configPath, selectedSchema),
        catch: invalid,
      });
    }
    yield* Effect.try({
      try: () =>
        validate(
          task,
          {
            type: "object",
            required: ["requiredChecks"],
            properties: {
              requiredChecks: schema.properties.requiredChecks!,
              models: schema.properties.models!,
              routes: {
                type: "object",
                properties: Object.fromEntries(
                  [
                    "coordinator-short",
                    "coordinator-long",
                    "plan",
                    "plan-specialist",
                    "build",
                    "build-mechanical",
                    "review",
                  ].map((id) => [
                    id,
                    {
                      type: "object",
                      properties: {
                        provider: { type: "string", pattern: "^\\S+$" },
                        model: { type: "string", pattern: "^\\S+$" },
                        effort: { enum: ["low", "medium", "high", "xhigh", "max", "none"] },
                        mode: { type: "string", pattern: "^\\S+$" },
                        fast: { type: "boolean" },
                        ...(!id.startsWith("coordinator-") ? { fallback: { type: "array", items: { type: "object", required: ["provider", "model"], properties: { provider: {type: "string", pattern: "^\\S+$"}, model: {type: "string", pattern: "^\\S+$"}, effort: {enum: ["low", "medium", "high", "xhigh", "max", "none"]}, mode: {type: "string", pattern: "^\\S+$"}, fast: {type: "boolean"} } } }, effortDowngrade: {type: "boolean"} } : {}),
                      },
                    },
                  ]),
                ),
              },
            },
          },
          "task",
          schema,
        ),
      catch: invalid,
    });
    yield* Effect.try({
      try: () => {
        if (config.routes || task.routes) resolveRoutes({ repo: config, brief: task });
      },
      catch: invalid,
    });
    const models = { ...config.models };
    for (const [role, settings] of Object.entries(task.models ?? {}))
      models[role] = { ...models[role], ...settings };
    return {
      schemaVersion: 1,
      baseline_commit: base,
      config_blob: blob,
      required_checks: [...new Set([...(config.requiredChecks ?? []), ...task.requiredChecks])],
      models,
    };
  });

export const resolveConfigAsyncEffect = (repo: string, base: string, task: Task) =>
  resolveConfigEffect(repo, base, task);

export function resolveConfig(repo: string, base: string, task: Task) {
  return runLegacy(resolveConfigEffect(repo, base, task));
}

export const pinConfigEffect = (file: string, bytes: string, repo: string) =>
  Effect.scoped(
    Effect.gen(function* () {
      const parent = yield* Effect.try({
        try: () => realpathSync(dirname(resolve(file))),
        catch: io,
      });
      const dest = join(parent, basename(file));
      const rel = relative(repo, dest);
      if (rel !== ".." && !rel.startsWith(".." + sep)) {
        return yield* Effect.fail(
          invalid(new Error("Save the run snapshot outside the product checkout.")),
        );
      }
      const temp = yield* Effect.acquireRelease(
        Effect.try({ try: () => mkdtempSync(join(parent, ".coffee-bean-")), catch: io }),
        (path) => Effect.sync(() => rmSync(path, { recursive: true, force: true })),
      );
      const ready = join(temp, "snapshot");
      yield* Effect.try({ try: () => writeFileSync(ready, bytes, { mode: 0o600 }), catch: io });
      yield* pinSync(ready, dest, bytes).pipe(
        Effect.mapError((error) => {
          const cause = error.cause;
          if (
            (cause as Error).message === "A different run configuration is already pinned here."
          ) {
            return new PinConflict({ message: (cause as Error).message, cause });
          }
          return io(cause);
        }),
      );
    }),
  );

export const repoRootEffect = (repo: string) =>
  Effect.gen(function* () {
    const root = yield* git(repo, "rev-parse", "--show-toplevel");
    return yield* Effect.try({ try: () => realpathSync(root), catch: io });
  });

// Route snapshots share the same committed-blob validation as repo-config.
export const resolveRouteSnapshotEffect = (repo: string, base: string, task: Task) =>
  Effect.gen(function* () {
    const config = yield* resolveConfigEffect(repo, base, task);
    const settings = config.config_blob
      ? (JSON.parse(yield* git(repo, "cat-file", "blob", config.config_blob)) as Settings)
      : {};
    const host = yield* Effect.try({ try: () => loadHostSnapshot(), catch: invalid });
    const routes = yield* Effect.try({
      try: () => resolveRoutes({ host: host?.roles, repo: settings, brief: task }),
      catch: invalid,
    });
    return {
      schemaVersion: 1,
      baseline_commit: base,
      config_blob: config.config_blob,
      host_file: host ? { path: host.path, sha256: host.sha256 } : null,
      routes: Object.fromEntries(Object.entries(routes).map(([id, item]) => [id, { ...item, candidates: item.candidates ?? [{route: item.route, billing: billingFor(item.route)}], effortDowngrade: item.effortDowngrade ?? false }])) as Record<RoleId, ResolvedRoute>,
    };
  });
