/** Navigation only, existing route and readiness kinds. */
export function nextWorkspaceHref(projectId,kind){
 const routes={"define-gate":"quality","resolve-failed-gate":"quality","unblock-work":"roadmap","review-candidate":"quality","prepare-gate":"quality","continue-work":"prompt","verify-release":"release-orchestration"};
 if(typeof projectId!=="string"||!/^project:[a-z0-9][a-z0-9-]{0,158}$/.test(projectId)||!Object.hasOwn(routes,kind))return null;
 return "/projects/"+encodeURIComponent(projectId)+"/"+routes[kind];
}
