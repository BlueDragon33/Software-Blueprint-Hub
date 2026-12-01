import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectExecutionMode} from '../../scripts/aerg-resource-selection.candidate.mjs';
const policy=JSON.parse(readFileSync(new URL('../../control/auto-execution-resource-governance.v1.candidate.json',import.meta.url),'utf8'));
const valid={chatAvailable:true,requestedMode:'WORK',strictChatOnly:false,chatCannotComplete:true,authorized:true,available:true,zeroSpendVerified:true,boundedTask:true,allRelevantAllowancesIdentified:true,allowances:[{id:'a',freshAuthoritative:true,remainingPercent:50,estimatedConsumptionPercent:10}]};
const cases=[
 ['Chat default',{requestedMode:'CHAT'},'CHAT_ONLY','CHAT_DEFAULT'],
 ['strict scope',{strictChatOnly:true},'CHAT_ONLY','STRICT_SCOPE_OR_UNKNOWN'],
 ['unknown scope',{strictChatOnly:undefined},'CHAT_ONLY','STRICT_SCOPE_OR_UNKNOWN'],
 ['Chat capable',{chatCannotComplete:false},'CHAT_ONLY','EXCEPTION_NOT_ESTABLISHED'],
 ['no authority',{authorized:false},'CHAT_ONLY','EXCEPTION_NOT_ESTABLISHED'],
 ['unknown cost',{zeroSpendVerified:false},'CHAT_ONLY','EXCEPTION_NOT_ESTABLISHED'],
 ['unknown allowance set',{allRelevantAllowancesIdentified:false},'CHAT_ONLY','USAGE_UNVERIFIED'],
 ['empty usage',{allowances:[]},'CHAT_ONLY','USAGE_UNVERIFIED'],
 ['stale usage',{allowances:[{...valid.allowances[0],freshAuthoritative:false}]},'CHAT_ONLY','USAGE_UNVERIFIED'],
 ['malformed usage',{allowances:[{...valid.allowances[0],remainingPercent:'80'}]},'CHAT_ONLY','USAGE_UNVERIFIED'],
 ['20 percent boundary',{allowances:[{...valid.allowances[0],remainingPercent:20,estimatedConsumptionPercent:0}]},'CHAT_ONLY','RESERVE_PROTECTED'],
 ['below reserve',{allowances:[{...valid.allowances[0],remainingPercent:19}]},'CHAT_ONLY','RESERVE_PROTECTED'],
 ['predicted breach',{allowances:[{...valid.allowances[0],remainingPercent:21,estimatedConsumptionPercent:2}]},'CHAT_ONLY','RESERVE_PROTECTED'],
 ['one of two allowances protected',{allowances:[valid.allowances[0],{...valid.allowances[0],id:'b',remainingPercent:20}]},'CHAT_ONLY','RESERVE_PROTECTED'],
 ['duplicate allowance',{allowances:[valid.allowances[0],valid.allowances[0]]},'CHAT_ONLY','USAGE_UNVERIFIED'],
 ['Chat unavailable with unknown usage',{chatAvailable:false,allowances:[]},'BLOCKED','USAGE_UNVERIFIED'],
 ['Chat unavailable with verified usage',{chatAvailable:false},'BLOCKED','CHAT_UNAVAILABLE_OR_UNKNOWN'],
 ['Chat availability unknown with verified usage',{chatAvailable:undefined},'BLOCKED','CHAT_UNAVAILABLE_OR_UNKNOWN'],
 ['bounded exception',{},'WORK_CANDIDATE','BOUNDED_EXCEPTION_ELIGIBLE_FOR_EXISTING_AUTHORITY_REVIEW'],
 ['bounded Codex exception',{requestedMode:'CODEX'},'CODEX_CANDIDATE','BOUNDED_EXCEPTION_ELIGIBLE_FOR_EXISTING_AUTHORITY_REVIEW'],
 ['ends exactly at reserve',{allowances:[{...valid.allowances[0],remainingPercent:21,estimatedConsumptionPercent:1}]},'WORK_CANDIDATE','BOUNDED_EXCEPTION_ELIGIBLE_FOR_EXISTING_AUTHORITY_REVIEW']
];
for(const [name,patch,mode,reason] of cases)test(name,()=>assert.deepEqual(selectExecutionMode(policy,{...valid,...patch}),{mode,reason,launchAuthorized:false}));
test('proposal has no publication or project authority',()=>{assert.equal(policy.status,'DRAFT_NOT_ACTIVE');for(const k of ['ratified','published','productionReleaseAuthority','grantsProjectAuthority','grantsQualityGateAuthority'])assert.equal(policy.authority[k],false);assert.equal(policy.execution.automaticConsolidation,false);assert.equal(policy.resource.quotaEvasion,false);assert.equal(policy.execution.quality.failedRemedyCap,3)});
