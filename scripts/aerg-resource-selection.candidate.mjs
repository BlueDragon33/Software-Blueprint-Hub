// Pure advisory candidate only. No tool invocation, authority issuance or persistence.
export function selectExecutionMode(policy, input={}){
 const fail=reason=>({mode:input.chatAvailable===true?'CHAT_ONLY':'BLOCKED',reason,launchAuthorized:false});
 if(policy?.status!=='DRAFT_NOT_ACTIVE'||policy?.resource?.reserveRemainingPercent!==20)return fail('UNRECOGNIZED_CANDIDATE');
 if(input.requestedMode!=='WORK'&&input.requestedMode!=='CODEX')return fail('CHAT_DEFAULT');
 if(input.strictChatOnly!==false)return fail('STRICT_SCOPE_OR_UNKNOWN');
 if(input.chatCannotComplete!==true||input.authorized!==true||input.available!==true||input.zeroSpendVerified!==true||input.boundedTask!==true)return fail('EXCEPTION_NOT_ESTABLISHED');
 if(input.allRelevantAllowancesIdentified!==true||!Array.isArray(input.allowances)||!input.allowances.length)return fail('USAGE_UNVERIFIED');
 const reserve=policy.resource.reserveRemainingPercent;
 const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
 const ids=new Set();
 for(const a of input.allowances){
  if(!a||typeof a.id!=='string'||!a.id.trim()||ids.has(a.id)||a.freshAuthoritative!==true||!valid(a.remainingPercent)||!valid(a.estimatedConsumptionPercent))return fail('USAGE_UNVERIFIED');
  ids.add(a.id);
  if(a.remainingPercent<=reserve||a.remainingPercent-a.estimatedConsumptionPercent<reserve)return fail('RESERVE_PROTECTED');
 }
 if(input.chatAvailable!==true)return fail('CHAT_UNAVAILABLE_OR_UNKNOWN');
 return {mode:input.requestedMode+'_CANDIDATE',reason:'BOUNDED_EXCEPTION_ELIGIBLE_FOR_EXISTING_AUTHORITY_REVIEW',launchAuthorized:false};
}
