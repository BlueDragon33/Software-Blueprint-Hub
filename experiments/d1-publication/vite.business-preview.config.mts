import {defineConfig} from "vite";
import {cloudflare} from "@cloudflare/vite-plugin";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {readFileSync,writeFileSync} from "node:fs";
import {localPublicationBuildRevision} from "../../packages/runtime/src/publication-runtime-revision.ts";
import {attestConstitutionAuthoritySources,constitutionPublicationPaths} from "../../packages/application/src/constitution-publication-sources.ts";
import {generateStandaloneContractValidators} from "../../packages/contracts/src/standalone-validation.ts";
const repo=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const web=resolve(repo,"apps/web");
const revision=localPublicationBuildRevision(web);
if(process.env.EXPECTED_CANDIDATE_REVISION!==revision)throw Error("Exact business Preview source required");
const sources=Object.fromEntries(constitutionPublicationPaths.slice(0,5).map(p=>[p,readFileSync(resolve(repo,p),"utf8")]));
const computed=attestConstitutionAuthoritySources(sources,revision,process.env.GITHUB_RUN_ID??"");
if(computed.policyVersion!=="1.3.0")throw Error("Business Preview source policy mismatch");
// Source identity calculation only, not a live publication/admission attestation.
console.log("BUSINESS_SOURCE_AUTHORITY_DIGEST",computed.authoritySetDigest);
const compiler=resolve(repo,"packages/contracts/src/schema-compiler");
const standalone=resolve(repo,"packages/contracts/node_modules/.blueprint-business-contracts.cjs");
writeFileSync(standalone,generateStandaloneContractValidators(),"utf8");
const virtual="virtual:blueprint-business-preview-build";
export default defineConfig({root:web,publicDir:false,plugins:[
  {name:"bp00-business-source-identity",enforce:"pre",resolveId(source,importer){
    if(source===virtual)return "\0"+virtual;
    if(importer&&source.startsWith(".")){const t=resolve(dirname(importer.split("?")[0]!),source);if(t===compiler||t===compiler+".ts")return standalone;}
    return null;
  },load(id){if(id==="\0"+virtual)return "export const workerBuildRevision="+JSON.stringify(revision)+";export const businessAuthoritySetDigest="+JSON.stringify(computed.authoritySetDigest)+";";return null;}},
  cloudflare({config:{name:"software-blueprint-hub",main:"./worker/business-preview-index.ts",compatibility_date:"2026-05-15",compatibility_flags:["nodejs_compat"],workers_dev:false,preview_urls:false,assets:{run_worker_first:true,not_found_handling:"none"},vars:{BLUEPRINT_PERSISTENCE_PROVIDER:"d1"},d1_databases:[{binding:"BLUEPRINT_CANONICAL_DB",database_name:"blueprint-d1-local-qa",database_id:"00000000-0000-0000-0000-000000000003",remote:false}]},viteEnvironment:{name:"business_preview"},inspectorPort:false})
]});
