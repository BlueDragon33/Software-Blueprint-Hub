/** Navigation only, existing route and readiness kinds. */
export function nextWorkspaceHref(projectId,kind,targetId){
 const routes={"define-gate":"quality","resolve-failed-gate":"quality","unblock-work":"roadmap","review-candidate":"quality","prepare-gate":"quality","continue-work":"prompt","verify-release":"release-orchestration"};
 if(typeof projectId!=="string"||!/^project:[a-z0-9][a-z0-9-]{0,158}$/.test(projectId)||!Object.hasOwn(routes,kind))return null;
 const path="/projects/"+encodeURIComponent(projectId)+"/"+routes[kind];
 if(targetId===undefined||targetId===null)return path;
 if(typeof targetId!=="string"||!targetId.trim()||targetId.length>512)return null;
 if(routes[kind]==="quality")return path+"?"+new URLSearchParams({gate:targetId}).toString();
 if(kind==="unblock-work")return path+"#"+encodeURIComponent("work-"+targetId);
 return path;
}
