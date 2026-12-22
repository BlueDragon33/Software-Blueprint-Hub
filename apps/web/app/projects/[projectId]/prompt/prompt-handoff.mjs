/** Observed source/snapshot comparison; no dispatch or authorization. */
export function inspectPromptHandoff(expected,latest,currentSourceRevision){
 const digest=x=>typeof x==="string"&&/^sha256:[0-9a-f]{64}$/.test(x);
 if(!expected||typeof expected.projectId!=="string"||!/^project:[a-z0-9][a-z0-9-]{0,158}$/.test(expected.projectId)||!digest(expected.sourceRevision)||!digest(expected.contentHash)||typeof expected.projectionId!=="string"||!expected.projectionId)return {ok:false,reason:"INVALID_REQUEST"};
 if(!latest||latest.projectId!==expected.projectId||latest.id!==expected.projectionId||latest.contentHash!==expected.contentHash||latest.sourceRevision!==expected.sourceRevision)return {ok:false,reason:"SNAPSHOT_CHANGED"};
 if(!digest(currentSourceRevision)||currentSourceRevision!==expected.sourceRevision)return {ok:false,reason:"SOURCE_CHANGED"};
 if(typeof latest.content!=="string"||!latest.content.trim())return {ok:false,reason:"NO_CONTENT"};
 return {ok:true,content:latest.content,sourceRevision:latest.sourceRevision};
}
