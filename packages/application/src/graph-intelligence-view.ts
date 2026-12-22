/** Browser-safe projection helpers; no IO, authority or server imports. */
import type { GraphIntelligenceProjection } from "./graph-intelligence";

export const graphDomains = ["constitution", "projects", "architecture", "security", "data",
  "agents", "workflows", "qa", "evidence", "operations", "human"] as const;
export type GraphDomain = typeof graphDomains[number];
export const graphRelations = ["dependency", "data-flow", "control", "evidence"] as const;
export type GraphRelation = typeof graphRelations[number];

/** Direction is declared once. A change to a dependency/evidence impacts its consumers. */
export const graphEdgeContracts = {
  "depends-on": { relation: "dependency", impact: "reverse" },
  "requires-gate": { relation: "control", impact: "reverse" },
  "supported-by": { relation: "evidence", impact: "reverse" },
  "release-evidence": { relation: "evidence", impact: "reverse" },
  governs: { relation: "control", impact: "forward" },
  constrains: { relation: "control", impact: "forward" },
  feeds: { relation: "data-flow", impact: "forward" },
  scopes: { relation: "control", impact: "none" },
  "requires-approval": { relation: "control", impact: "reverse" },
  "implements-requirement": { relation: "evidence", impact: "reverse" }
} as const satisfies Record<string, { relation: GraphRelation; impact: "forward" | "reverse" | "none" }>;
export type GraphEdgeKind = keyof typeof graphEdgeContracts;

export const GRAPH_LIMITS = Object.freeze({ nodes: 1200, edges: 6000, renderedNodes: 120 });

export interface GraphImpact {
  readonly nodeId: string;
  /** Shortest deterministic explanation path, preserving each edge's actual semantics. */
  readonly path: readonly string[];
}
export function indexGraphImpact(graph: GraphIntelligenceProjection, changedId: string,
  relations: readonly GraphRelation[] = graphRelations) {
  const outgoing = new Map(graph.nodes.map(n => [n.id, [] as { to: string; edge: string }[]]));
  if (!outgoing.has(changedId)) throw new TypeError("Unknown impact source");
  for (const e of graph.edges) {
    const contract = graphEdgeContracts[e.kind];
    if (!relations.includes(e.relation) || contract.impact === "none") continue;
    const [from, to] = contract.impact === "forward" ? [e.from, e.to] : [e.to, e.from];
    outgoing.get(from)!.push({ to, edge: e.id });
  }
  const previous = new Map<string, { from: string; edge: string } | null>([[changedId, null]]);
  const queue = [changedId];
  for (let i = 0; i < queue.length; i++) {
    const from = queue[i]!;
    for (const next of outgoing.get(from)!) {
      if (previous.has(next.to)) continue;
      previous.set(next.to, { from, edge: next.edge }); queue.push(next.to);
    }
  }
  return {
    nodeIds: queue.slice(1) as readonly string[],
    pathTo(nodeId: string): readonly string[] {
      const path: string[] = [];
      let step = previous.get(nodeId);
      while (step) { path.push(step.edge); step = previous.get(step.from); }
      return path.reverse();
    }
  };
}

export function traceGraphImpact(graph: GraphIntelligenceProjection, changedId: string,
  relations: readonly GraphRelation[] = graphRelations): readonly GraphImpact[] {
  const index = indexGraphImpact(graph, changedId, relations);
  return index.nodeIds.map(nodeId => ({ nodeId, path: index.pathTo(nodeId) }));
}
