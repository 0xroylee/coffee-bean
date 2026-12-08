import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function packageRoot(url: string): string {
  let dir = dirname(fileURLToPath(url));
  for (;;) {
    try {
      if (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).name === "coffee-bean")
        return dir;
    } catch {
      /* Continue upwards. */
    }
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`coffee-bean package root not found from ${url}`);
    dir = parent;
  }
}
