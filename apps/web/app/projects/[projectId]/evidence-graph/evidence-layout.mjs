/** Layout only: reuses existing canonical provenance graph; no new graph state. */
export function layoutEvidenceGraph(graph, limit=120) {
  const kinds=["work-package","quality-gate","gate-evidence","release"];
  const W=200,H=46,GX=68,GY=18,P=30;
  if(!Array.isArray(graph?.nodes)||!Array.isArray(graph?.edges)||!Number.isInteger(limit)||limit<1||limit>120)throw new TypeError("Invalid graph view");
  const byId=new Map(), buckets=kinds.map(()=>[]);
  for(const n of graph.nodes){
    const k=kinds.indexOf(n.kind);
    if(k<0||typeof n.id!=="string"||!n.id||byId.has(n.id))throw new TypeError("Invalid graph node");
    byId.set(n.id,n);buckets[k].push(n);
  }
  for(const b of buckets)b.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const chosen=buckets.map(()=>[]);
  for(let i=0,count=0;count<Math.min(limit,byId.size);i++){
    for(let k=0;k<4&&count<limit;k++)if(buckets[k][i]){chosen[k].push(buckets[k][i]);count++}
  }
  const positions=new Map(), nodes=[], layers=[];
  for(let k=0;k<4;k++){
    const x=P+k*(W+GX);
    layers.push({kind:kinds[k],x,count:chosen[k].length,total:buckets[k].length});
    chosen[k].forEach((n,i)=>{const p={id:n.id,x,y:P+28+i*(H+GY),width:W,height:H,kind:n.kind,label:n.label,status:n.status};positions.set(n.id,p);nodes.push(p)});
  }
  const edges=[];
  for(const e of graph.edges){
    if(!byId.has(e.from)||!byId.has(e.to))throw new TypeError("Unknown graph endpoint");
    const a=positions.get(e.from),b=positions.get(e.to);
    if(!a||!b)continue;
    const y1=a.y+H/2,y2=b.y+H/2;
    let d;
    if(a.x===b.x){const x=a.x+W;d=`M${x} ${y1} C${x+28} ${y1-12},${x+28} ${y2+12},${x} ${y2}`}
    else {const forward=a.x<b.x,x1=a.x+(forward?W:0),x2=b.x+(forward?0:W),m=(x1+x2)/2;d=`M${x1} ${y1} C${m} ${y1},${m} ${y2},${x2} ${y2}`}
    edges.push({from:e.from,to:e.to,kind:e.kind,explanation:e.explanation,d});
  }
  return {nodes,edges,layers,width:P*2+4*W+3*GX,height:Math.max(120,P*2+28+Math.max(0,...chosen.map(b=>b.length))*(H+GY)),omittedNodes:graph.nodes.length-nodes.length,omittedEdges:graph.edges.length-edges.length};
}
