import type { Blueprint } from "./board-blueprint.ts";

export type Zoom = 0 | 1 | 2;
export type FlowRow = {
  text: string;
  node: string;
  heading?: true;
  tone?: Blueprint["stages"][string]["tone"] | "active" | "dim";
};

export function flowRows(
  blueprint: Blueprint,
  zoom: Zoom,
  describe: (role: string) => string,
  active?: string,
): FlowRow[] {
  const rows: FlowRow[] = [];
  const seen = new Set<string>();
  const incoming = new Set<string>();
  const stages = Object.entries(blueprint.stages);
  for (const [, stage] of stages) {
    for (const target of Object.keys(stage.next ?? {})) incoming.add(target);
  }

  function draw(id: string, prefix: string, branch: string, rails: string, condition?: string) {
    const stage = blueprint.stages[id]!;
    const repeated = seen.has(id);
    const label = stage.label;
    rows.push({
      node: id,
      ...(!repeated ? { heading: true } : {}),
      text: prefix + branch + (repeated ? "↪ " : active === id ? "● " : "") + "[" + label + "]",
      tone: active === id ? "active" : stage.tone,
    });
    if (zoom === 2 && condition)
      rows.push({ node: id, text: rails + condition + " → " + label, tone: "dim" });
    if (repeated) return;
    seen.add(id);
    if (zoom > 0) {
      for (const role of stage.roles)
        rows.push({ node: id, text: rails + describe(role), tone: "dim" });
      if (zoom === 2 && stage.summary)
        rows.push({ node: id, text: rails + stage.summary, tone: "dim" });
    }

    const edges = Object.entries(stage.next ?? {});
    if (edges.length === 1) {
      const [target, when] = edges[0]!;
      draw(target, rails, "↓ ", rails, when);
    } else {
      const indent = zoom === 2 ? "    " : "  ";
      for (const [index, [target, when]] of edges.entries()) {
        const last = index === edges.length - 1;
        const fork = last ? "└" : "├";
        draw(target, rails, fork + "─→ ", rails + (last ? " " : "│") + indent, when);
      }
    }
  }

  // Unconnected components and cycles with no root remain visible.
  const roots = stages.map(([id]) => id).filter((id) => !incoming.has(id));
  for (const id of [...roots, ...stages.map(([id]) => id)]) {
    if (!seen.has(id)) draw(id, "", "", "");
  }
  return rows;
}
