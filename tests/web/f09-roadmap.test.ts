import { test } from 'vitest';
import type { WorkPackage } from '@blueprint-os/contracts';
import assert from 'node:assert/strict';
import {projectRoadmap, workAnchor} from '../../apps/web/app/projects/[projectId]/roadmap/coordination.mjs';

const make=(id:string,status:WorkPackage['status'],dependencies:string[]=[],qualityGateIds:string[]=[],projectId='project:p')=>({id,projectId,title:id.toUpperCase(),purpose:'Read-only',status,dependencies,qualityGateIds});
test('separates recorded status from incomplete and missing dependencies',()=>{
 const rows=projectRoadmap('project:p', [make('done','completed'),make('doing','in-progress'),make('dependent','planned',['done','doing','not-known'])]);
 assert.deepEqual(rows[2]!.dependencies.map(x=>[x.id,x.status,x.title]),[['done','completed','DONE'],['doing','in-progress','DOING'],['not-known',null,null]]);
 assert.equal(rows[2]!.blocked,true);
 assert.equal(rows[1]!.blocked,false);
 assert.equal(rows[2]!.work.status,'planned');
});
test('does not present a missing reason, owner or gate evidence as known',()=>{
 const [row]=projectRoadmap('project:p', [make('halt','blocked',[],['required-gate'])]);
 assert.equal(row!.blocked,true);
 assert.equal(row!.dependencies.length,0);
 assert.equal("assignee" in row!.work,false);
 assert.equal("evidence" in row!.work,false);
});
test('does not fabricate a new blocker for historical terminal work',()=>{
 const rows=projectRoadmap('project:p', [make('archived','archived',['unknown']),make('completed','completed',['unknown'])]);
 assert.deepEqual(rows.map(x=>x.blocked),[false,false]);
});
test('rejects cross-project or ambiguous data',()=>{
 assert.throws(()=>projectRoadmap('project:p',[make('other','ready',[],[],'project:other')]),/scope/);
 assert.throws(()=>projectRoadmap('project:p',[make('dup','planned'),make('dup','ready')]),/scope/);
});
test('stable DOM IDs distinguish separate records and the fragment round trips',()=>{
 assert.notEqual(workAnchor('wp:example'),workAnchor('wp-example'));
 assert.equal(decodeURIComponent('#'+encodeURIComponent(workAnchor('wp:a/b'))),'#work-wp:a/b');
});

test('shares the exact observed blocker reason across read-only surfaces',()=>{
 const rows=projectRoadmap('project:p', [make('done','completed'),make('testing','testing'),make('halt','blocked'),make('halt-complete','blocked',['done']),make('wait','planned',['testing']),make('missing','ready',['missing-ref']),make('ready','ready',['done']),make('past','completed',['missing-ref'])]);
 assert.deepEqual(rows.map(x=>x.blockerReason),[null,null,"Hồ sơ ghi đang bị chặn, chưa có lý do cụ thể trong danh sách phụ thuộc.","Hồ sơ ghi đang bị chặn, chưa có lý do cụ thể trong danh sách phụ thuộc.","Còn bước phụ thuộc chưa hoàn thành hoặc chưa có hồ sơ.","Còn bước phụ thuộc chưa hoàn thành hoặc chưa có hồ sơ.",null,null]);
 assert.deepEqual(rows.map(x=>x.blocked),[false,false,true,true,true,true,false,false]);
 assert.equal(rows[5]!.work.status,'ready');
});
