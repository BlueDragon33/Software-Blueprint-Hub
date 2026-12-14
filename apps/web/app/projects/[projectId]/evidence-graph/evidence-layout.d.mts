import type { QualityEvidenceGraphProjection } from "@blueprint-os/application";
export function layoutEvidenceGraph(graph: Pick<QualityEvidenceGraphProjection,"nodes"|"edges">, limit?: number): {
 nodes: {id:string;x:number;y:number;width:number;height:number;kind:QualityEvidenceGraphProjection["nodes"][number]["kind"];label:string;status:string|null}[];
 edges: {from:string;to:string;kind:string;explanation:string;d:string}[];
 layers: {kind:QualityEvidenceGraphProjection["nodes"][number]["kind"];x:number;count:number;total:number}[];
 width:number;height:number;omittedNodes:number;omittedEdges:number;
};
