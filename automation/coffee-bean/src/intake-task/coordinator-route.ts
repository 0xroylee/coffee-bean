export function coordinatorModel(runLength: string): string {
  if (runLength === "short") return "claude-sonnet-5-5";
  if (runLength === "long") return "claude-opus-5-5";
  throw new Error("--run-length must be short or long.");
}
