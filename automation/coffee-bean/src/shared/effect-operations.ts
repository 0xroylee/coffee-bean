import { Effect } from "effect";

// Keep each flow's typed failures internally and return their original cause to callers.
export function effectOperations<E extends { cause: unknown }>(failure: (cause: unknown) => E) {
  const operation = <A>(action: () => A | Promise<A>) =>
    Effect.tryPromise({ try: async () => action(), catch: failure });

  async function execute<A>(program: Effect.Effect<A, E>): Promise<A> {
    const result = await Effect.runPromise(
      program.pipe(Effect.catchDefect((cause) => Effect.fail(failure(cause))), Effect.result),
    );
    if (result._tag === "Failure") throw result.failure.cause;
    return result.success;
  }

  return { operation, execute };
}
