// Server-only invocation boundary for the already selected factory. The caller
// identity is obtained from a trusted host resolver, NEVER from the operation
// body. There is no fetch handler, new service, automatic binding or key loading.
const denied=()=>Object.freeze({ok:false,reason:"PROTECTED_M06_ROUTE_DENIED"});
export function createCourseworkMaintenanceIngress({createServer,resolvePrivateActor,resolveHumanActor,authorizeHuman,config}){
  if(![createServer,resolvePrivateActor,resolveHumanActor,authorizeHuman].every(f=>typeof f==="function")||!config?.pin)throw TypeError("M06_AUTHENTICATED_HOST_REQUIRED");
  const pin=Object.freeze({...config.pin,recoveryReference:Object.freeze({...config.pin.recoveryReference})});
  const keys=["issuerId","audience","keyFingerprint","routeDecisionId","routeRevision","policyVersion"];
  const allowed=async op=>{
    const caller=await resolvePrivateActor(op);
    return !!caller&&caller.principalId===pin.recipientPrincipalId&&caller.principalId!==pin.senderPrincipalId&&keys.every(k=>caller[k]===pin[k]);
  };
  const server=createServer({...config,pin,authorizePrivateCaller:(_ctx,op)=>allowed(op),authorizeHuman});
  // The actual AM adapter consumes only the three recipient methods. Human
  // dispatch and readback are separated and never accept a principal in input.
  const recipient=Object.freeze({
    async readCurrent(context){try{return await allowed("read")?await server.readCurrent(context):null;}catch{return null;}},
    async prepareProof(command){try{return await allowed("prepare")?await server.prepareProof(command):null;}catch{return null;}},
    async submitRecipient(command){try{return await allowed("submit")?await server.submitRecipient(command):denied();}catch{return denied();}}
  });
  const human=Object.freeze({
    async dispatch(command){try{const actor=await resolveHumanActor("dispatch");return actor?await server.dispatch(actor,command):denied();}catch{return denied();}},
    async readBack(){try{const actor=await resolveHumanActor("review");return actor?await server.readBack(actor):null;}catch{return null;}}
  });
  return Object.freeze({recipient,human});
}
