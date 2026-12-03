import type { QualityEvidenceGraphProjection } from "@blueprint-os/application";
import { layoutEvidenceGraph } from "./evidence-layout.mjs";
const names = {"work-package":"Work Packages","quality-gate":"Quality Gates","gate-evidence":"Evidence","release":"Releases"} as const;
const colors = {"work-package":"#38bdf8","quality-gate":"#a78bfa","gate-evidence":"#2dd4bf","release":"#fbbf24"} as const;
export const evidenceNodeAnchor = (id: string) => "evidence-node-" + id;
export function EvidenceNeuralView({graph}:{readonly graph:QualityEvidenceGraphProjection}) {
 const view=layoutEvidenceGraph(graph);
 if(!view.nodes.length) return null;
 return <section className="workspace-section" aria-label="Canonical relationship visualization">
   <h3>Neural provenance view</h3>
   <p>Recorded relationships only · arrows do not imply execution or acceptance. Select a node to open its record below.</p>
   <p>{view.nodes.length}/{graph.nodes.length} nodes · {view.edges.length}/{graph.edges.length} links shown.
   {view.omittedNodes || view.omittedEdges ? " Remaining records and relationships are listed below." : ""}</p>
   <div role="region" aria-label="Scrollable provenance graph" tabIndex={0} style={{overflow:"auto",maxHeight:560,borderRadius:12,background:"#0b1322"}}>
    <svg width={view.width} height={view.height} aria-label="Recorded provenance relationships" role="group">
     <defs><marker id="provenance-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7Z" fill="#94a3b8"/></marker></defs>
     {view.layers.map(l=><text key={l.kind} x={l.x+100} y={28} textAnchor="middle" fill={colors[l.kind]} fontSize={12}>{names[l.kind]} · {l.count}/{l.total}</text>)}
     {view.edges.map((e,i)=><path key={e.kind+":"+e.from+":"+e.to+":"+i} d={e.d} stroke="#94a3b8" strokeOpacity={0.58} fill="none" markerEnd="url(#provenance-arrow)"><title>{e.explanation}</title></path>)}
     {view.nodes.map(n=><a key={n.id} href={"#"+encodeURIComponent(evidenceNodeAnchor(n.id))} aria-label={n.label+" · "+(n.status??"status unrecorded")}>
       <title>{n.label} · {n.id} · {n.status??"status unrecorded"}</title>
       <rect x={n.x} y={n.y} width={n.width} height={n.height} rx={8} fill="#17243a" stroke={colors[n.kind]}/>
       <text x={n.x+10} y={n.y+18} fill="#f1f5f9" fontSize={12}>{n.label.length>26?n.label.slice(0,25)+"…":n.label}</text>
       <text x={n.x+10} y={n.y+34} fill={colors[n.kind]} fontSize={10}>{n.status??"No recorded status"}</text>
     </a>)}
    </svg>
   </div>
 </section>;
}
