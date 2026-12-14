import {pathToFileURL} from "node:url";

const account = "f88a42260814230aa4a151abbfe5659d";
export const previewDatabase = "00f8a685-452f-472c-81c5-4d0b1c4037c9";
const database = "application-management-preview-db";
const endpoint = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${previewDatabase}`;
const inventorySql = "SELECT name, type, wr, strict FROM pragma_table_list WHERE schema = 'main' ORDER BY name LIMIT 129";
const ledger = new Set(["d1_migrations","bp00_preview_migrations"]);
const allowSystem = new Set(["sqlite_schema","sqlite_sequence","sqlite_stat1","_cf_KV"]);
const identifier = value => typeof value === "string" && /^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(value);
const require = (condition, code) => {if (!condition) throw new Error(code);};

export async function inspectPreviewD1({getMetadata, select, now=()=>new Date()}){
  const metadata=await getMetadata();
  require(metadata?.uuid === previewDatabase && metadata.name === database,"WRONG_D1");
  const started=now();
  const tables=await select(inventorySql);
  require(Array.isArray(tables)&&tables.length>0&&tables.length<=128,"TABLE_INVENTORY_UNBOUNDED");
  const business=[];
  const names=new Set();
  for(const item of tables){
    require(identifier(item?.name) && !names.has(item.name),"UNEXPECTED_SCHEMA");
    names.add(item.name);
    if(allowSystem.has(item.name)||item.name.toLowerCase().startsWith("_cf_")) continue;
    // Do not execute views, virtual tables or attacker-controlled identifiers.
    require(item.type==="table", "UNEXPECTED_NON_TABLE");
    if(!ledger.has(item.name))business.push(item.name);
  }
  // Existing AM preview has this table. Its absence is schema drift, not proof of no credentials.
  require(business.includes("deploy_ops_credentials"),"AM_SCHEMA_MARKER_MISSING");
  const counts=[];
  for(const name of business) {
    // At most one data row needs to be examined in the general census.
    // Credentials may be counted, but their values are never selected.
    const sql=name==="deploy_ops_credentials"
      ? 'SELECT COUNT(*) AS n FROM "deploy_ops_credentials"'
      : `SELECT EXISTS(SELECT 1 FROM "${name}" LIMIT 1) AS n`;
    const rows=await select(sql);
    const n=rows?.[0]?.n;
    require(rows?.length===1 && Number.isSafeInteger(n) && n>=0 &&
      (name==="deploy_ops_credentials"||n<=1),"UNEXPECTED_COUNT");
    if(n>0)counts.push({name,count:name==="deploy_ops_credentials"?n:undefined});
  }
  const reread=await select(inventorySql);
  require(JSON.stringify(reread)===JSON.stringify(tables),"SCHEMA_CHANGED_DURING_READ");
  const finished=now();
  require(finished-started<=5*60*1000 && finished>=started,"INVENTORY_TOO_OLD");
  return {database,uuid:previewDatabase,observedAt:finished.toISOString(),businessTables:business.length,
    credentialRows:counts.find(x=>x.name==="deploy_ops_credentials")?.count??0,
    nonemptyBusinessTables:counts.length,status:counts.length?"BLOCKED_DATA_PRESENT":"NO_BUSINESS_ROWS_OBSERVED",
    freshExclusivityCheckRequired:true,deploymentAuthority:false,writes:0};
}

export async function fromCloudflare(token, fetcher=fetch){
  require(typeof token==="string"&&/^[A-Za-z0-9_-]{20,}$/.test(token),"READ_TOKEN_REQUIRED");
  const headers={authorization:`Bearer ${token}`};
  const get=async(url,params)=>{
    let res;
    try{res=await fetcher(url,{...params,redirect:"error",signal:AbortSignal.timeout(10000)});}
    catch{throw new Error("CLOUDFLARE_UNAVAILABLE");}
    require(res.ok,"CLOUDFLARE_READ_DENIED");
    const payload=await res.json();
    require(payload?.success===true,"CLOUDFLARE_READ_FAILED");
    return payload.result;
  };
  return inspectPreviewD1({
    getMetadata:()=>get(endpoint,{headers}),
    select:async sql=>{
      const result=await get(endpoint+"/query",{method:"POST",
        headers:{...headers,"content-type":"application/json"},body:JSON.stringify({sql})});
      require(result?.length===1&&result[0].success===true,"CLOUDFLARE_QUERY_FAILED");
      return result[0].results;
    }
  });
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    require(process.argv.length===2,"UNEXPECTED_ARGUMENTS");
    const result=await fromCloudflare(process.env.M06_CLOUDFLARE_D1_READ_TOKEN);
    console.log(JSON.stringify(result));
    if(result.status!=="NO_BUSINESS_ROWS_OBSERVED")process.exitCode=2;
  }catch(error){
    const reason=/^[A-Z_]{1,60}$/.test(error?.message)?error.message:"UNVERIFIED";
    console.log(JSON.stringify({status:"UNVERIFIED",reason,deploymentAuthority:false,writes:0}));
    process.exitCode=2;
  }
}
