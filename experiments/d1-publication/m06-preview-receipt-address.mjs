import {M06_PREVIEW_FIRST,M06_PREVIEW_LAST} from "./m06-preview-midpoint.mjs";

/**
 * Server-only Preview composition. The trusted operators pass the existing
 * WorkPackage store and authorized address index for the same Preview.
 * Preview addresses are a secondary index, never a proof or a Start flag.
 */
export function createM06PreviewReceiptAddress({channel,workPackages,slots}={}){
  if(channel!=="m06-coursework-preview" || typeof workPackages?.append!=="function" ||
    typeof workPackages.inspectStart!=="function" || typeof slots?.reserve!=="function"){
    throw new Error("M06_RECEIPT_PREVIEW_ONLY");
  }
  return Object.freeze({
    async append(actor,command,now){
      // A refused or failed canonical write must never allocate an address.
      const work=await workPackages.append(actor,command,now);
      const handoff=work?.courseworkHandoff;
      if(work?.id!==command?.workId ||
         work.projectId!=="project:application-management" ||
         handoff?.assignment?.workId!==work.id ||
         handoff.assignment.domain!=="coursework" ||
         !Array.isArray(handoff.receipts) ||
         handoff.receipts?.[0]?.stage!=="dispatched" ||
         !handoff.receipts.some(receipt=>receipt.proofRef===command.receiptRef)){
        throw new Error("M06_ADDRESS_RECEIPT_READBACK_REQUIRED");
      }
      if(work.status==="archived")return {work,address:null,addressState:"ARCHIVED"};
      try{
        const address=await slots.reserve(actor,work.id);
        if(Number.isInteger(address)&&address>=M06_PREVIEW_FIRST&&address<=M06_PREVIEW_LAST){
          return {work,address,addressState:"INDEXED"};
        }
      }catch{ /* The verified store record was already committed. */ }
      // This is a degraded index, not failure of the canonical receipt.
      // An authorized retry with the same proof/current version can repair it.
      return {work,address:null,addressState:"REPAIR_PENDING"};
    },
    inspectStart(actor,command){
      return workPackages.inspectStart(actor,command);
    }
  });
}
