import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createM06PreviewSlots,M06_PREVIEW_SLOT_SCHEMA,M06_PREVIEW_FIRST,M06_PREVIEW_LAST} from "./m06-preview-midpoint.mjs";

const actor={principalId:"github:fixture"};
const projectId="project:application-management";
const build=()=> {
  const sqlite=new DatabaseSync(":memory:");
  sqlite.exec(`CREATE TABLE am_existing(address INTEGER PRIMARY KEY, payload TEXT NOT NULL);
    INSERT INTO am_existing VALUES (3,'keep'),(999999,'keep at boundary');
    ${M06_PREVIEW_SLOT_SCHEMA}`);
  const db={prepare(sql){const stmt=sqlite.prepare(sql);return {bind(...args){return {
    first:async()=>stmt.get(...args)??null,
    run:async()=>{stmt.run(...args);return {success:true};}
  };}};}};
  const slots=createM06PreviewSlots({channel:"m06-coursework-preview",db,
    authorize:async (a,id)=>a.principalId===actor.principalId && id.startsWith("work:ok")
      ? {id,projectId,domain:"coursework",status:"ready"}:null});
  return {sqlite,slots,db};
};
test("allocates exactly the midpoint and leaves existing AM bytes unchanged",async()=>{
  const f=build();
  try{
    const before=JSON.stringify(f.sqlite.prepare("SELECT * FROM am_existing ORDER BY address").all());
    assert.equal(await f.slots.reserve(actor,"work:ok-1"),M06_PREVIEW_FIRST);
    assert.equal(await f.slots.reserve(actor,"work:ok-2"),M06_PREVIEW_FIRST+1);
    assert.equal(JSON.stringify(f.sqlite.prepare("SELECT * FROM am_existing ORDER BY address").all()),before);
  }finally{f.sqlite.close();}
});
test("parallel attempts allocate once per work and do not collide",async()=>{
  const f=build();
  try{
    const rows=await Promise.all([f.slots.reserve(actor,"work:ok-a"),f.slots.reserve(actor,"work:ok-b"),
      f.slots.reserve(actor,"work:ok-a")]);
    assert.deepEqual(rows,[M06_PREVIEW_FIRST,M06_PREVIEW_FIRST+1,M06_PREVIEW_FIRST]);
    assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS n FROM bp00_preview_address_slots").get().n,2);
  }finally{f.sqlite.close();}
});
test("no auto address, no first-half overflow and no upper overflow",()=>{
  const f=build();
  try{
    assert.throws(()=>f.sqlite.prepare("INSERT INTO bp00_preview_address_slots(work_id) VALUES (?)").run("work:a"),/NOT NULL/);
    const insert=f.sqlite.prepare("INSERT INTO bp00_preview_address_slots(address,work_id) VALUES (?,?)");
    assert.throws(()=>insert.run(M06_PREVIEW_FIRST-1,"work:a"),/CHECK/);
    assert.throws(()=>insert.run(M06_PREVIEW_LAST+1,"work:a"),/CHECK/);
  }finally{f.sqlite.close();}
});
test("when upper half is full it does not wrap or orphan a retry",async()=>{
  const f=build();
  try{
    f.sqlite.prepare("INSERT INTO bp00_preview_address_slots VALUES (?,?)").run(M06_PREVIEW_LAST-1,"work:prior");
    assert.equal(await f.slots.reserve(actor,"work:ok-last"),M06_PREVIEW_LAST);
    await assert.rejects(f.slots.reserve(actor,"work:ok-overflow"),/M06_PREVIEW_RANGE_FULL/);
    assert.equal(await f.slots.reserve(actor,"work:ok-last"),M06_PREVIEW_LAST);
  }finally{f.sqlite.close();}
});
test("wrong project, archived or unauthorized actor deny before DB read",async()=>{
  const never={prepare:()=>{throw new Error("D1 must not be accessed");}};
  for(const [project,domain,status] of [["project:other","coursework","ready"],[projectId,"visa","ready"],[projectId,"coursework","archived"]]){
    const slots=createM06PreviewSlots({channel:"m06-coursework-preview",db:never,
      authorize:async(_actor,id)=>({id,projectId:project,domain,status})});
    await assert.rejects(slots.reserve(actor,"work:ok"),/UNAUTHORIZED/);
  }
  const f=build();
  try{await assert.rejects(f.slots.reserve({principalId:"github:other"},"work:ok"),/UNAUTHORIZED/);}
  finally{f.sqlite.close();}
});
test("no wiring in production or without injected authority",()=>{
  const db={prepare(){}};
  assert.throws(()=>createM06PreviewSlots({channel:"production",db,authorize(){}}),/PREVIEW_BINDING_REQUIRED/);
  assert.throws(()=>createM06PreviewSlots({channel:"m06-coursework-preview",db}),/PREVIEW_BINDING_REQUIRED/);
});
