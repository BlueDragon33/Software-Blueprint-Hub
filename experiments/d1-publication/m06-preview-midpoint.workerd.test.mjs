import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Miniflare} from "miniflare";
import {createM06PreviewSlots,M06_PREVIEW_SLOT_SCHEMA,M06_PREVIEW_FIRST} from "./m06-preview-midpoint.mjs";

test("one isolated D1 keeps AM's existing rows and BP-00 midpoint after restart",{timeout:20000},async()=>{
  const directory=await mkdtemp(join(tmpdir(),"m06-logical-d1-"));
  const start=()=>new Miniflare({modules:true,script:"export default {fetch:()=>new Response('local test')};",
    d1Databases:{DB:"m06-midpoint-test-only"},d1Persist:directory});
  const actor={principalId:"github:fixture-only"};
  const open=db=>createM06PreviewSlots({channel:"m06-coursework-preview",db,
    authorize:async(_actor,id)=>({id,projectId:"project:application-management",domain:"coursework",status:"ready"})});
  let worker=start();
  try{
    let db=await worker.getD1Database("DB");
    await db.prepare("CREATE TABLE am_existing(address INTEGER PRIMARY KEY,payload TEXT NOT NULL)").run();
    await db.batch([db.prepare("INSERT INTO am_existing VALUES (0,'original')"),
      db.prepare("INSERT INTO am_existing VALUES (999999,'original-boundary')")]);
    const before=(await db.prepare("SELECT address,payload FROM am_existing ORDER BY address").all()).results;
    await db.prepare(M06_PREVIEW_SLOT_SCHEMA).run();
    const slots=open(db);
    const [a,b,retry]=await Promise.all([slots.reserve(actor,"work:a"),slots.reserve(actor,"work:b"),slots.reserve(actor,"work:a")]);
    assert.equal(a,retry);assert.deepEqual([a,b].sort((x,y)=>x-y),[M06_PREVIEW_FIRST,M06_PREVIEW_FIRST+1]);
    await worker.dispose();worker=start();
    db=await worker.getD1Database("DB");
    assert.deepEqual((await db.prepare("SELECT address,payload FROM am_existing ORDER BY address").all()).results,before);
    assert.equal(await open(db).reserve(actor,"work:a"),a);
    assert.equal(await open(db).reserve(actor,"work:c"),M06_PREVIEW_FIRST+2);
  }finally{await worker.dispose();await rm(directory,{recursive:true,force:true});}
});
