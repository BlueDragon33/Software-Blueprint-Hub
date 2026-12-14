import {layoutEvidenceGraph} from './evidence-layout.mjs';
function run(layout){
  const n=(id,kind)=>({id,kind,label:id,status:null});
  const e=(from,to,kind="depends-on")=>({from,to,kind,explanation:"recorded relation"});
  const sample={nodes:[n("w2","work-package"),n("w1","work-package"),n("g","quality-gate"),n("e","gate-evidence"),n("r","release")],edges:[e("w2","w1"),e("w1","g","requires-gate"),e("g","e","supported-by"),e("r","e","release-evidence")]};
  const expect=(v)=>{if(!v)throw Error("assertion failed")};
  const throws=f=>{let ok=false;try{f()}catch{ok=true}expect(ok)};
  const cases=[
    ["empty view",()=>{const r=layout({nodes:[],edges:[]});expect(r.height>0&&r.nodes.length===0)}],
    ["source links exactly preserved",()=>{const r=layout(sample);expect(r.edges.length===4&&r.edges.every((x,i)=>x.from===sample.edges[i].from&&x.to===sample.edges[i].to&&x.kind===sample.edges[i].kind))}],
    ["stable positions after input reorder",()=>{expect(JSON.stringify(layout(sample).nodes)===JSON.stringify(layout({...sample,nodes:[...sample.nodes].reverse()}).nodes))}],
    ["no generated edges",()=>expect(layout({...sample,edges:[]}).edges.length===0)],
    ["layers do not overlap",()=>{const r=layout(sample);expect(r.nodes.every((a,i)=>r.nodes.slice(i+1).every(b=>a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y)))}],
    ["bounded view discloses omissions",()=>{const r=layout(sample,3);expect(r.nodes.length===3&&r.omittedNodes===2&&r.omittedEdges===sample.edges.length-r.edges.length)}],
    ["large view represents all present kinds",()=>{const r=layout({nodes:[...Array.from({length:200},(_,i)=>n("w"+i,"work-package")),n("g","quality-gate"),n("e","gate-evidence"),n("r","release")],edges:[]});expect(r.nodes.length===120&&r.layers.every(l=>l.count>0))}],
    ["unknown endpoint rejected",()=>throws(()=>layout({...sample,edges:[e("w1","unknown")]}))],
    ["duplicate node rejected",()=>throws(()=>layout({...sample,nodes:[...sample.nodes,sample.nodes[0]]}))]
  ];
  return cases.map(([name,f])=>{try{f();return {name,pass:true}}catch(err){return {name,pass:false,error:String(err)}}});
}
const results=run(layoutEvidenceGraph); console.log(JSON.stringify(results,null,2)); if(results.some(r=>!r.pass))process.exitCode=1;
