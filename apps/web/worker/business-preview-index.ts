import { Auth } from "@auth/core";
import { getToken } from "@auth/core/jwt";
import { createD1BlueprintServerRuntime, type D1CanonicalBinding } from "@blueprint-os/runtime/d1";
import { createAuthJsConfig } from "../src/auth/authjs-config";
import { businessOrigin, readBusinessAdmission, handleBusinessPreview } from "./business-preview";
import { workerBuildRevision, businessAuthoritySetDigest } from "virtual:blueprint-business-preview-build";
type Env = {BLUEPRINT_PERSISTENCE_PROVIDER?:unknown; BLUEPRINT_CANONICAL_DB?:D1CanonicalBinding; BLUEPRINT_BP00_BUSINESS_ADMISSION?:unknown; AUTH_SECRET?:string; GITHUB_ID?:string; GITHUB_SECRET?:string};
export default {
  async fetch(request:Request,env:Env):Promise<Response> {
    const admission=readBusinessAdmission(env.BLUEPRINT_BP00_BUSINESS_ADMISSION,{revision:workerBuildRevision,authoritySetDigest:businessAuthoritySetDigest});
    const unavailable=()=>new Response("BUSINESS_PREVIEW_NOT_ADMITTED",{status:503,headers:{"cache-control":"private, no-store","x-content-type-options":"nosniff"}});
    if(!admission || new URL(request.url).origin!==businessOrigin || env.BLUEPRINT_PERSISTENCE_PROVIDER!=="d1" || !env.BLUEPRINT_CANONICAL_DB || typeof env.BLUEPRINT_CANONICAL_DB.prepare!=="function" || typeof env.BLUEPRINT_CANONICAL_DB.batch!=="function" || !env.AUTH_SECRET?.trim() || !env.GITHUB_ID?.trim() || !env.GITHUB_SECRET?.trim())return unavailable();
    try {
      const runtime=createD1BlueprintServerRuntime(env.BLUEPRINT_CANONICAL_DB,undefined,workerBuildRevision);
      const authConfig=createAuthJsConfig({authSecret:env.AUTH_SECRET,githubClientId:env.GITHUB_ID,githubClientSecret:env.GITHUB_SECRET});
      return await handleBusinessPreview(request,admission,{
        runtime,
        async readActor(req) {
          const claims=await getToken({req:{headers:new Headers(req.headers)},secret:env.AUTH_SECRET!,secureCookie:true});
          if(!claims || claims.blueprintProvider!=="github" || typeof claims.blueprintProviderSubject!=="string" || !claims.blueprintProviderSubject.trim())return null;
          const principal=await runtime.authority.resolveExistingIdentity({provider:"github",providerSubject:claims.blueprintProviderSubject});
          return principal?{principalId:principal.id}:null;
        },
        auth(req) {
          const h=new Headers(req.headers);
          h.delete("forwarded");h.delete("x-forwarded-host");h.delete("x-forwarded-proto");h.delete("x-forwarded-port");
          h.set("host",new URL(businessOrigin).host);
          return Auth(new Request(req,{headers:h}),authConfig);
        }
      });
    } catch {return unavailable();}
  }
};
