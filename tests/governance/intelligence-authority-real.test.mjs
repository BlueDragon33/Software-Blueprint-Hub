import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthorityService} from '../../packages/core/src/authority.ts';
import {createIntelligenceManifest,DEFENSE_PRODUCER,encodeIntelligenceManifest,HUB_REPOSITORY} from '../../packages/contracts/src/intelligence-exchange.mjs';
import {prepareProjectAuthorizedIntelligenceReference} from '../../packages/application/src/intelligence-reference.mjs';

// Real AuthorityService class, in-memory repository and synthetic actor records.
// NO network session, real credentials, authenticated persistence or admission.
const observedAt=Date.parse('2026-11-19T12:00:00.000Z');
function fixture(){
 const manifest=createIntelligenceManifest({
  producer:DEFENSE_PRODUCER,sourceRevision:'a'.repeat(40),
  contentRevision:1,timestamp:'2026-11-19T00:00:00.000Z',
  evidenceId:'1a97553b-b9dd-42a3-a071-08b6028eec56',
  outcome:'DEFENSE_REVIEW_REQUIRED'
 });
 return {manifest,wire:encodeIntelligenceManifest(manifest)};
}
function context({roles={},owner=null,actorId='viewer',projectId=DEFENSE_PRODUCER,sourceTrusted=true}={}){
 const calls={owner:0,role:0,trust:0};
 const repo={
  async isSystemOwner(principalId){calls.owner++;return principalId===owner;},
  async findProjectRole(proj,principalId){calls.role++;return roles[proj+':'+principalId]??null;}
 };
 const authority=new AuthorityService(repo);
 const {wire,manifest}=fixture();
 const actor=actorId===null?null:{principalId:actorId};
 const readTrust=()=>{calls.trust++;return sourceTrusted?{
  id:manifest.id,producer:manifest.producer,consumer:HUB_REPOSITORY,readAllowed:true,
  currentSource:{sourceRevision:manifest.sourceRevision,integrityDigest:manifest.integrityDigest,
   expiresAt:observedAt+60000,revoked:false},
  previousReference:null
 }:null;};
 return {wire,manifest,calls,options:{authority,actor,projectId,readTrust,observedAt}};
}
test('real Hub AuthorityService admits exact-project VIEWER on valid trusted pin, read-only',async()=>{
 const x=context({roles:{[DEFENSE_PRODUCER+':viewer']:'VIEWER'}});
 const r=await prepareProjectAuthorizedIntelligenceReference(x.wire,x.options);
 assert.equal(r.status,'REFERENCE_PREPARED');
 assert.equal(r.reference.producer,DEFENSE_PRODUCER);
 assert.equal(x.calls.role,1);assert.equal(x.calls.trust,1);
 assert.equal(Object.hasOwn(r.reference,'canonicalPass'),false);
});
test('real Hub AuthorityService rejects foreign-project role and unassigned actor before trust',async()=>{
 for(const x of [context({roles:{'project:other:viewer':'VIEWER'}}),context()] ){
  await assert.rejects(prepareProjectAuthorizedIntelligenceReference(x.wire,x.options),
   {code:'AUTHORIZATION_DENIED'});
  assert.equal(x.calls.trust,0);
 }
});
test('real Hub AuthorityService requires valid actor; System Owner role still uses source pin',async()=>{
 const unauth=context({actorId:null,owner:'owner'});
 await assert.rejects(prepareProjectAuthorizedIntelligenceReference(unauth.wire,unauth.options),
  {code:'AUTHENTICATION_REQUIRED'});
 assert.equal(unauth.calls.trust,0);
 const owner=context({actorId:'owner',owner:'owner'});
 const r=await prepareProjectAuthorizedIntelligenceReference(owner.wire,owner.options);
 assert.equal(r.status,'REFERENCE_PREPARED');
 assert.equal(owner.calls.trust,1);
});
test('PROJECT_READ cannot override revoked or absent source trust',async()=>{
 const x=context({roles:{[DEFENSE_PRODUCER+':viewer']:'REVIEWER'},sourceTrusted:false});
 await assert.rejects(prepareProjectAuthorizedIntelligenceReference(x.wire,x.options),{code:'SCOPE_DENIED'});
 assert.equal(x.calls.trust,1);
});
test('projectId disagreement fails even for authorized scope and makes no trust request',async()=>{
 const x=context({roles:{'project:other:viewer':'OWNER'},projectId:'project:other'});
 await assert.rejects(prepareProjectAuthorizedIntelligenceReference(x.wire,x.options),
  {code:'PROJECT_SCOPE_MISMATCH'});
 assert.equal(x.calls.trust,0);
});
