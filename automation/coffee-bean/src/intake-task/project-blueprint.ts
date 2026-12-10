import {
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { blueprintTemplate, projectBlueprintPath, readBlueprint } from "../lark/board-blueprint.ts";
import { blueprintConfig, configuredRoutes } from "./repo-config.ts";

const stat = (path: string) => lstatSync(path, { throwIfNoEntry: false });

export function readProjectConfig(repo: string) {
  const directory = join(repo, ".coffee-bean");
  const folder = stat(directory);
  if (folder && !folder.isDirectory()) throw new Error(".coffee-bean must be a directory.");
  const path = join(directory, "config.json");
  const file = stat(path);
  if (file && !file.isFile()) throw new Error(".coffee-bean/config.json must be a regular file.");
  return file ? blueprintConfig(readFileSync(path, "utf8")) : { schemaVersion: 1 };
}

export type ProjectSettings = ReturnType<typeof readProjectConfig>;

export function saveProjectConfig(
  repo: string,
  update: (old: ProjectSettings) => ProjectSettings,
  createBlueprint = false,
) {
  const directory = join(repo, ".coffee-bean");
  mkdirSync(directory, { recursive: true });
  if (!stat(directory)?.isDirectory()) throw new Error(".coffee-bean must be a directory.");
  const lock = join(directory, ".blueprint-init");
  mkdirSync(lock);
  try {
    const current = readProjectConfig(repo);
    const next = update(current);
    const output = JSON.stringify(next, null, 2) + "\n";
    blueprintConfig(output);
    configuredRoutes(next);
    if (createBlueprint) {
      const target = projectBlueprintPath(repo);
      if (!stat(target)) {
        const staged = join(lock, "blueprint.yaml");
        writeFileSync(staged, blueprintTemplate);
        try {
          linkSync(staged, target);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        }
      }
      if (!stat(target)?.isFile())
        throw new Error(".coffee-bean/blueprint.yaml must be a regular file.");
      readBlueprint(target);
    }
    if (JSON.stringify(current) !== JSON.stringify(next)) {
      const staged = join(lock, "config.json");
      writeFileSync(staged, output);
      renameSync(staged, join(directory, "config.json"));
    }
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

export function routesForPreview(config: ProjectSettings) {
  return configuredRoutes({ ...config, preset: config.preset ?? "mixed" });
}
