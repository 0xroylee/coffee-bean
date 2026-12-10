import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { Data, Effect } from "effect";
import { runMain } from "../shared/cli.ts";
import { onboardCommand, onboardUsage } from "./onboard-command.ts";
import { blueprintCommand, blueprintUsage } from "./blueprint-command.ts";
import { pinConfigEffect, repoRootEffect, resolveConfigEffect } from "./repo-config.ts";
import type { Task } from "./repo-config.ts";

class CliError extends Data.TaggedError("CliError")<{ message: string }> {}
export { resolveConfig } from "./repo-config.ts";

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const program = Effect.gen(function* () {
    if (process.argv[2] === "onboard") {
      const args = process.argv.slice(3);
      if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
        console.log(onboardUsage);
        return;
      }
      const repo = yield* repoRootEffect(process.cwd());
      yield* Effect.tryPromise({
        try: () => onboardCommand(repo, args),
        catch: (error) => new CliError({ message: (error as Error).message }),
      });
      return;
    }
    if (process.argv[2] === "blueprint") {
      const [action, ...args] = process.argv.slice(3);
      if (!action || action === "--help" || action === "-h") {
        console.log(blueprintUsage);
        return;
      }
      const repo = yield* repoRootEffect(process.cwd());
      const output = yield* Effect.try({
        try: () => blueprintCommand(repo, action, args),
        catch: (error) => new CliError({ message: (error as Error).message }),
      });
      console.log(output);
      return;
    }
    const values = yield* Effect.try({
      try: () =>
        parseArgs({
          options: {
            repo: { type: "string" },
            base: { type: "string" },
            task: { type: "string" },
            out: { type: "string" },
          },
        }).values,
      catch: (error) => new CliError({ message: (error as Error).message }),
    });
    if (!values.repo || !values.base || !values.task) {
      return yield* Effect.fail(
        new CliError({
          message: "Usage: repo-config.mjs --repo DIR --base SHA --task FILE [--out FILE]",
        }),
      );
    }
    const repo = yield* repoRootEffect(values.repo);
    const task = yield* Effect.try({
      try: () => JSON.parse(readFileSync(values.task!, "utf8")) as Task,
      catch: (error) => new CliError({ message: (error as Error).message }),
    });
    const config = yield* resolveConfigEffect(repo, values.base, task);
    const bytes = JSON.stringify(config, null, 2) + "\n";
    if (values.out) yield* pinConfigEffect(values.out, bytes, repo);
    process.stdout.write(bytes);
  });
  await runMain(program, {
    exitCodes: { CliError: 1, ConfigInvalid: 1, ConfigIO: 1, PinConflict: 1 },
  });
}
