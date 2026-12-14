"use server";

import { revalidatePath } from "next/cache";
import { getCourseworkHumanOperator } from "../../../../src/server/runtime";
import type { CourseworkHumanResult } from "@blueprint-os/runtime/d1";

/** The only untrusted inputs are the explicit selected operation and the
 * displayed digest. Identity and every decision field are resolved afresh. */
export async function executeCourseworkHumanAction(operation:string,confirmationDigest:string):Promise<CourseworkHumanResult> {
  try {
    if(typeof operation!=="string"||operation.length>30||typeof confirmationDigest!=="string"||!/^sha256:[a-f0-9]{64}$/.test(confirmationDigest))return {ok:false,reason:"PROTECTED_M06_ROUTE_DENIED"};
    const operator=getCourseworkHumanOperator();
    if(!operator)return {ok:false,reason:"PROTECTED_M06_ROUTE_DENIED"};
    const result=await operator.execute(operation,confirmationDigest);
    if(result.ok) revalidatePath("/projects/"+encodeURIComponent("project:application-management")+"/prompt");
    return result;
  }catch{return {ok:false,reason:"PROTECTED_M06_ROUTE_DENIED"};}
}
