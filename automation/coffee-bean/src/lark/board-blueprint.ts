import { existsSync, lstatSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import * as Schema from "effect/Schema";
import { parseDocument } from "yaml";
import bundled from "../../lark/blueprint.yaml" with { type: "text" };

const Id = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]*$/));
const Label = Schema.String.check(Schema.isPattern(/\S/u));
const Stage = Schema.Struct({
  label: Label,
  roles: Schema.NonEmptyArray(Id),
  tone: Schema.optionalKey(
    Schema.Literals(["accent", "running", "waiting", "blocked", "ready", "review"]),
  ),
  summary: Schema.optionalKey(Label),
  next: Schema.optionalKey(Schema.Record(Id, Label)),
});
const Config = Schema.Struct({
  schemaVersion: Schema.Literal(1),
  roles: Schema.Record(Id, Label),
  stages: Schema.Record(Id, Stage),
});
const decode = Schema.decodeUnknownSync(Config, { onExcessProperty: "error" });

function parseBlueprint(text: string, source: string) {
  try {
    const document = parseDocument(text, { stringKeys: true, prettyErrors: false });
    const [error] = [...document.errors, ...document.warnings];
    if (error) throw error;
    const config = decode(document.toJS());
    if (!Object.keys(config.stages).length) throw new Error("Declare at least one stage.");
    for (const [id, stage] of Object.entries(config.stages)) {
      for (const role of stage.roles) {
        if (!Object.hasOwn(config.roles, role))
          throw new Error(`Stage "${id}" uses unknown role "${role}".`);
      }
      for (const target of Object.keys(stage.next ?? {})) {
        if (!Object.hasOwn(config.stages, target))
          throw new Error(`Stage "${id}" points to unknown stage "${target}".`);
      }
    }
    return config;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Blueprint ${source}: ${message}`);
  }
}

export type Blueprint = typeof Config.Type;
export const blueprintTemplate = bundled;
export const defaultBlueprint = parseBlueprint(bundled, "lark/blueprint.yaml");

export function readBlueprint(path?: string): Blueprint {
  return path ? parseBlueprint(readFileSync(path, "utf8"), path) : defaultBlueprint;
}


export function projectRoot(cwd: string) {
  for (let directory = resolve(cwd); ; directory = dirname(directory)) {
    if (existsSync(join(directory, ".git"))) return directory;
    if (dirname(directory) === directory) return undefined;
  }
}

export function projectBlueprintPath(repo: string) {
  return join(repo, ".coffee-bean", "blueprint.yaml");
}

export function findProjectBlueprint(repo: string | undefined) {
  if (!repo) return undefined;
  const path = projectBlueprintPath(repo);
  return lstatSync(path, { throwIfNoEntry: false }) ? path : undefined;
}
