import { amIntakeBinding, amIntakeRegistrySnapshot, assertAmIntakeReconciliation, assertAmIntakeEmpty, assertAmIntakeConfirmation } from "../../apps/web/src/server/am-profile-intake.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const contract=JSON.parse(readFileSync(new URL("../../control/candidates/active-next-action-chat-ui.v2.json",import.meta.url),"utf8"));
const proposal=readFileSync(new URL("../../docs/amendments/ACTIVE-NEXT-ACTION-CHAT-001.md",import.meta.url),"utf8");
const instructions=readFileSync(new URL("../../docs/UANA-CHATGPT-PROJECT-INSTRUCTIONS.v2.md",import.meta.url),"utf8");
const active=readFileSync(new URL("../../docs/UNIVERSAL-CONSTITUTION.md",import.meta.url),"utf8");
const version=JSON.parse(readFileSync(new URL("../../control/universal-constitution-version.json",import.meta.url),"utf8"));
test("candidate never changes the active authority",()=>{assert.equal(contract.status,"PROPOSED_ONLY");assert.ok(["1.3.0","1.4.0","1.5.0"].includes(version.policyVersion));assert.equal(contract.authority.basePolicyVersion,"1.3.0");assert.equal(contract.authority.targetPolicyVersion,null);assert.equal(contract.authority.ratificationRecord,null);assert.equal(contract.release.claimActive,false);assert.match(active,/Status: \*\*ACTIVE UNIVERSAL LAW\*\*/);});
test("all 12 proposed refinements have dedicated textual content",()=>{assert.equal(contract.requirementIds.length,12);assert.equal(new Set(contract.requirementIds).size,12);for(const id of contract.requirementIds)assert.match(proposal,new RegExp("\\b"+id+"\\b"));});
test("one-click direct action is not a copy or guaranteed host installation",()=>{const [cta]=contract.actions;assert.equal(cta.kind,"host-new-user-turn");assert.equal(cta.requiresUserGesture,true);assert.equal(cta.requiresNativeCopy,false);assert.equal(cta.grantsAuthority,false);assert.equal(contract.scope.hostButtonInstallationByRepository,false);assert.equal(contract.scope.externalHubCanSendChatTurn,false);assert.match(instructions,/GitHub commit cannot install buttons/);});
test("advanced panel is optional with two scoped streams",()=>{assert.equal(contract.operations.noMandatoryForm,true);assert.equal(contract.operations.optionalAdvanced,true);assert.deepEqual(contract.streams,["existing-canonical-work","optional-proposed-addition"]);assert.equal(contract.actions[1].kind,"local-expand");});
test("no fabricated runner or unattended chat execution",()=>{assert.equal(contract.operations.backgroundWithoutRunner,false);assert.equal(contract.operations.requiresLiveRevalidation,true);assert.equal(contract.operations.autoResumeOnlyWithinAuthorizedTurn,true);assert.match(instructions,/cannot/);});
test("PowerShell handoff is one bounded native batch, not repeated commands",()=>{assert.equal(contract.operations.windowsOnlyAfterEligibleConnectedWork,true);assert.equal(contract.operations.oneBoundedNativeBatch,true);assert.match(proposal,/timeout\/progress/);});
test("all protected authorities remain separated",()=>{assert.equal(contract.authority.productionAuthority,false);assert.equal(contract.release.ratification,"AUTHENTICATED_APPEND_ONLY");assert.equal(contract.release.publication,"ATOMIC_VERSION_SET_ONLY_AFTER_RATIFICATION");assert.deepEqual(contract.protectedCapabilities,["PROJECT_MUTATE","QUALITY_GATE_PASS","CONSTITUTION_RATIFICATION","PR_MERGE","PRODUCTION_RELEASE"]);});
test("distinguishes evidence from actual deployment and acceptance",()=>{assert.ok(contract.evidenceStates.indexOf("SOURCE_QA")<contract.evidenceStates.indexOf("INTEGRATION_QA"));assert.ok(contract.evidenceStates.indexOf("MERGED")<contract.evidenceStates.indexOf("DEPLOYED"));assert.ok(contract.evidenceStates.indexOf("DEPLOYED")<contract.evidenceStates.indexOf("ACCEPTED"));});
test("no new second control plane or payment dependency",()=>{assert.equal(contract.operations.zeroSpend,true);assert.equal(contract.scope.sourceOfTruth,"authenticated-existing-project-state");assert.match(proposal,/no new cloud service/i);});
test("host/project instruction deployment is opt-in, not implied by repo merge",()=>{assert.equal(contract.scope.requiresOwnerOptInForProjectInstructions,true);assert.match(instructions,/Owner-opt-in guidance/);});
test("old PRs explicitly reconciled before merging law",()=>{for(const n of [155,156,161,166,171,173])assert.ok(contract.references.relatedPrs.includes(n));assert.match(proposal,/PR #171/);});
test("mainline R15–R22 retain original obligations",()=>{for(let n=15;n<=22;n++)assert.match(active,new RegExp("R"+n+" —"));assert.equal(contract.authority.activePublishedVersionUnaffected,true);});

test("v2 visual controls cannot regress to a primary-only CTA",()=>{assert.equal(contract.presentation.summaryRequired,true);assert.equal(contract.presentation.showPrimaryAndSecondaryWhenHostSupports,true);assert.equal(contract.presentation.secondaryOptionalToUse,true);assert.equal(contract.presentation.primaryOnlyDoesNotPassV2UX,true);assert.match(instructions,/Always show both controls/);assert.match(proposal,/single primary-only button/);});
test("observed revision and UX truth are mandatory",()=>{assert.equal(contract.presentation.observedRevisionMustBeRevalidated,true);assert.equal(contract.presentation.currentWorkAndQaStatusGrounded,true);assert.equal(contract.presentation.falseLiveProgressForbidden,true);assert.equal(contract.presentation.unknownStateLabel,"UNVERIFIED");});
test("preview, close, advanced mode and user supplement remain honest",()=>{assert.equal(contract.presentation.closeOrPreviewTriggersExecution,false);assert.equal(contract.presentation.advancedModesAffectSubmittedPrompt,true);assert.equal(contract.presentation.mandatoryCheckbox,false);assert.equal(contract.presentation.accessibleKeyboardAndTouch,true);});

// Compact NAV-SUPPORT extension; preserve all 15 baseline tests.
const read=(p)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
const c=JSON.parse(read("control/candidates/active-next-action-chat-ui.v2.json"));
const p=c.presentation;
const doc=read("docs/design/constitutional-navigation-support-standard.v1.candidate.md");
const activeVersion=JSON.parse(read("control/universal-constitution-version.json"));
test("candidate preserves active authority",()=>{assert.equal(c.status,"PROPOSED_ONLY");assert.ok(["1.3.0","1.4.0","1.5.0"].includes(activeVersion.policyVersion));assert.equal(activeVersion.productionReleaseAuthority,false);assert.equal(c.authority.productionAuthority,false);assert.equal(c.authority.ratificationRecord,null);assert.equal(c.authority.claimActive,false);});
test("two focused controls and no repeated report",()=>{assert.deepEqual(p.defaultVisibleActions,["Theo Hiến pháp","Tạo prompt tiếp theo"]);assert.equal(p.summary,"ONE_NEXT_ACTION_ONLY");assert.equal(p.repeatReportMetadata,false);assert.equal(p.defaultExpanded,false);assert.equal(p.defaultPriority,"P0_FIRST");});
test("optional input, no forced wizard",()=>{assert.equal(p.optionalCustomRequirement,true);assert.equal(p.maxCustomRequirementLength,2000);assert.equal(p.mandatoryCheckbox,false);assert.deepEqual(p.conditionalActions,["Sao chép","Thực hiện tiếp"]);});
test("preview copy close cannot send; explicit gesture",()=>{for(const k of ["previewSends","closeSends","copySends"])assert.equal(p[k],false);assert.equal(p.sendRequiresExplicitGesture,true);});
test("source and authority fail closed",()=>{assert.equal(p.sourceRevalidationBeforeMutation,true);assert.equal(p.missingSourceDisablesExecution,true);assert.equal(p.protectedApprovalSeparate,true);});
test("host fallback and Hub boundary",()=>{assert.equal(c.scope.hostInstallationByRepository,false);assert.equal(c.scope.externalHubCanSendChatTurn,false);assert.equal(p.hubContinue,"VALIDATED_INTERNAL_NAVIGATION_ONLY");assert.equal(p.hostFallback,"VISIBLE_TEXT_AND_COPYABLE_PROMPT");});
test("per reply and accessibility",()=>{assert.equal(c.scope.perSubstantiveProjectResponse,true);assert.ok(p.repeatTurnRegressionMinimum>=3);assert.equal(p.keyboardTouch,true);assert.ok(p.minimumTargetCssPx>=44);});
test("immediate legal effect only after lawful publication, not product acceptance",()=>{assert.equal(c.publication.effectiveImmediatelyAfterValidRatificationAndPublication,true);assert.equal(c.publication.atomicVersionSetRequired,true);assert.equal(c.publication.independentOfUnrelatedProductRelease,true);assert.equal(c.publication.adoptionEvidenceRequired,true);assert.deepEqual(p.qualityAxes,["technical","user_value"]);assert.equal(c.zeroSpend,true);assert.equal(c.scope.canonicalLedger,"Issue #159");});
test("document aligns with contract and avoids invented installation",()=>{for(const s of [...p.defaultVisibleActions,...p.conditionalActions,"PROPOSED_ONLY","P0-first","Issue #159","A GitHub commit cannot install","three consecutive replies"])assert.ok(doc.includes(s),s);});

import {decideContinuation} from "../../scripts/navigation-support-execution.candidate.mjs";
const step=(id,over={})=>({id,packageId:"wp1",priority:"P0",state:"READY",authorized:true,dependsOn:[],distinctRemedies:0,...over});
const run=(steps,over={})=>decideContinuation({sourceVerified:true,scopeAuthorized:true,currentPackage:"wp1",steps,...over});
test("three directions, default continuous, no background promise",()=>{assert.equal(c.executionDirection.defaultMode,"UNTIL_REQUIRED_GATE");assert.deepEqual(c.executionDirection.modes.map(x=>x.id),["ONE_STEP","ONE_PACKAGE","UNTIL_REQUIRED_GATE"]);assert.equal(c.executionDirection.noBackgroundPromise,true);assert.equal(c.executionDirection.maxDistinctRemedies,3);});
test("one step stops only after verified step count",()=>{assert.equal(run([step("a")],{mode:"ONE_STEP"}).action,"RUN_STEP");assert.equal(run([step("a",{state:"VERIFIED_DONE"}),step("b")],{mode:"ONE_STEP",completedStepIdsThisTurn:["a"]}).action,"STEP_COMPLETE");});
test("one package cannot move to another",()=>{const steps=[step("a",{state:"VERIFIED_DONE"}),step("b",{packageId:"wp2"})];assert.equal(run(steps,{mode:"ONE_PACKAGE"}).action,"PACKAGE_COMPLETE");assert.equal(run(steps).stepId,"b");});
test("independent eligible work before asking human",()=>{assert.equal(run([step("gate",{state:"HUMAN_REQUIRED"}),step("b")]).stepId,"b");assert.equal(run([step("gate",{state:"HUMAN_REQUIRED"})]).action,"ASK_HUMAN");});
test("P0 cannot be skipped for P1",()=>{assert.equal(run([step("a",{state:"CAPABILITY_BLOCKED"}),step("b",{priority:"P1"})]).action,"BLOCKED");assert.equal(run([step("a",{state:"VERIFIED_DONE"}),step("b",{priority:"P1"})]).stepId,"b");});
test("dependencies must have verified evidence",()=>{assert.equal(run([step("b",{dependsOn:["a"]}),step("a")]).stepId,"a");assert.equal(run([step("b",{dependsOn:["a"]}),step("a",{state:"VERIFIED_DONE"})]).stepId,"b");});
test("recoverable errors retry within bound, then report blocker",()=>{assert.equal(run([step("a",{state:"RECOVERABLE",distinctRemedies:2})]).action,"RETRY_STEP");assert.equal(run([step("a",{state:"RECOVERABLE",distinctRemedies:3})]).action,"BLOCKED");});
test("missing authority and source never send or ask for fake approval",()=>{assert.equal(run([step("a")],{sourceVerified:false}).action,"BLOCKED");assert.equal(run([step("a")],{scopeAuthorized:false}).action,"BLOCKED");assert.equal(run([step("a",{authorized:false})]).action,"BLOCKED");});
test("invalid mode or dependency rejected",()=>{assert.equal(run([step("a")],{mode:"ALL"}).action,"BLOCKED");assert.equal(run([step("a",{dependsOn:["missing"]})]).action,"BLOCKED");assert.equal(run([step("a"),step("a")]).action,"BLOCKED");});
test("verified completion is not a human question",()=>{assert.equal(run([step("a",{state:"VERIFIED_DONE"})]).action,"DONE");});
test("completion IDs cannot claim an unfinished or foreign step",()=>{for(const id of ["a","missing","foreign"])assert.equal(run([step("a"),step("foreign",{packageId:"wp2",state:"VERIFIED_DONE"})],{mode:"ONE_STEP",completedStepIdsThisTurn:[id]}).reason,"UNVERIFIED_COMPLETION");});

test("direction buttons are separate, visible and individually labeled",()=>{const v=c.executionDirection.controlPresentation;assert.equal(v.kind,"THREE_SEPARATE_BUTTONS");assert.equal(v.visibleByDefault,true);assert.equal(v.layout,"COMPACT_SEPARATE_WRAP");assert.ok(v.minimumTargetCssPx>=44);assert.equal(v.labelAndStopConditionVisible,false);assert.equal(v.selectedStopConditionVisible,true);assert.deepEqual(v.shortLabels,["1 bước","1 gói","Liên tục"]);assert.deepEqual(c.executionDirection.modes.map(m=>m.buttonLabel),["Thực hiện 1 bước","Hoàn thành 1 gói nhiệm vụ","Thực hiện liên tục đến cổng bắt buộc"]);for(const m of c.executionDirection.modes)assert.ok(doc.includes(m.buttonLabel));});
test("exclusive direction selection updates prompt but never executes or grants authority",()=>{const v=c.executionDirection.controlPresentation;assert.equal(v.selection,"EXCLUSIVE");assert.equal(v.selectedState,"VISIBLE_TEXT_AND_ICON");assert.equal(v.selectionSends,false);assert.equal(v.selectionUpdatesPrompt,true);assert.equal(v.selectionGrantsAuthority,false);assert.equal(v.explicitSendSeparate,true);assert.equal(c.executionDirection.defaultMode,"UNTIL_REQUIRED_GATE");});

import {initialPromptReview,promptReviewTransition,canSendReviewedPrompt} from "../../scripts/navigation-support-execution.candidate.mjs";
const ctx={mode:"UNTIL_REQUIRED_GATE",requirements:"",revision:"candidate-revision"};
const generated=()=>promptReviewTransition(initialPromptReview(),{type:"GENERATE",context:ctx,draft:"source-bound prompt"});
const approved=()=>promptReviewTransition(generated(),{type:"REVIEW"});
test("review required and no authority from text review",()=>{const r=c.presentation.promptReview;assert.equal(r.required,true);assert.equal(r.sendInitiallyDisabled,true);assert.equal(r.reviewSends,false);assert.equal(r.reviewGrantsProtectedAuthority,false);assert.equal(r.explicitSendRequired,true);assert.equal(canSendReviewedPrompt(generated(),ctx),false);assert.equal(canSendReviewedPrompt(approved(),ctx),true);});
test("mode, requirements and source drift invalidate review binding",()=>{for(const changed of [{mode:"ONE_STEP"},{requirements:"new"},{revision:"new"}])assert.equal(canSendReviewedPrompt(approved(),{...ctx,...changed}),false);assert.equal(canSendReviewedPrompt(promptReviewTransition(approved(),{type:"CHANGE_CONTEXT"}),ctx),false);});
test("editing and reverting cannot restore approval",()=>{let s=promptReviewTransition(approved(),{type:"EDIT",draft:"changed"});s=promptReviewTransition(s,{type:"EDIT",draft:"source-bound prompt"});assert.equal(canSendReviewedPrompt(s,ctx),false);});
test("regenerate and send consume review",()=>{assert.equal(canSendReviewedPrompt(promptReviewTransition(approved(),{type:"GENERATE",context:ctx,draft:"source-bound prompt"}),ctx),false);assert.equal(canSendReviewedPrompt(promptReviewTransition(approved(),{type:"SEND"}),ctx),false);});
test("empty draft, missing source and unknown mode fail closed",()=>{for(const context of [{...ctx,revision:""},{...ctx,mode:"UNKNOWN"}])assert.equal(canSendReviewedPrompt(promptReviewTransition(promptReviewTransition(initialPromptReview(),{type:"GENERATE",context,draft:"x"}),{type:"REVIEW"}),context),false);assert.equal(canSendReviewedPrompt(promptReviewTransition(promptReviewTransition(generated(),{type:"EDIT",draft:" "}),{type:"REVIEW"}),ctx),false);});

import {attachmentBinding} from "../../scripts/navigation-support-execution.candidate.mjs";
const imageRef={kind:"image",id:"host-image-1",version:"v1",accessible:true};
const fileRef={kind:"file",id:"host-file-2",version:"v1",accessible:true};
test("attachment contract and guidance preserve honest host boundary",()=>{const a=c.presentation.attachments;assert.deepEqual(a.kinds,["image","file"]);assert.equal(a.hostUploadOnlyWhenSupported,true);assert.equal(a.referenceFallback,true);assert.equal(a.contentIsUntrustedData,true);assert.equal(a.noImplicitUpload,true);assert.equal(a.missingRequiredBlocksExecution,true);assert.ok(c.presentation.promptReview.invalidateOn.includes("ATTACHMENTS"));assert.deepEqual(a.guide,["objective","requestedChange","constraints","acceptanceEvidence"]);});
test("attachment identity and revision bind approved prompt",()=>{const context={...ctx,attachments:[imageRef,fileRef]};const s=promptReviewTransition(promptReviewTransition(initialPromptReview(),{type:"GENERATE",context,draft:"reference attached data"}),{type:"REVIEW"});assert.equal(canSendReviewedPrompt(s,context),true);assert.equal(canSendReviewedPrompt(s,{...context,attachments:[fileRef,imageRef]}),true);for(const attachments of [[imageRef],[imageRef,{...fileRef,version:"v2"}],[imageRef,{...fileRef,accessible:false}],[]])assert.equal(canSendReviewedPrompt(s,{...context,attachments}),false);});
test("unresolved, duplicate and malformed attachments fail closed",()=>{for(const attachments of [[{...imageRef,accessible:false}],[imageRef,imageRef],[{...fileRef,version:""}],[{kind:"file",id:"name.pdf"}],null]){assert.equal(attachmentBinding(attachments),null);const context={...ctx,attachments};assert.equal(canSendReviewedPrompt(promptReviewTransition(promptReviewTransition(initialPromptReview(),{type:"GENERATE",context,draft:"x"}),{type:"REVIEW"}),context),false);}});

import {constitutionPublicationProfile} from "../../packages/application/src/constitution-publication-sources.ts";
import {buildNavigationPublicationCandidate} from "../../scripts/check-constitution-1.4-candidate.mjs";
test("publication profiles are fixed and do not accept caller paths or unknown versions",()=>{assert.equal(constitutionPublicationProfile("1.2.0").targetVersion,"1.3.0");assert.equal(constitutionPublicationProfile("1.3.0").targetVersion,"1.4.0");const successor=constitutionPublicationProfile("1.4.0");assert.deepEqual(successor,{targetVersion:"1.5.0",patchPath:"docs/amendments/CONSTITUTION-1.5-NAV-COORDINATION-PUBLICATION.candidate.patch",descriptorPath:"artifacts/constitution-1.5-candidate.json",attestationPath:"artifacts/constitution-1.5-authority-set.json",pins:{predecessor:"sha256:229b4084e5f4efe0a70432bb447ca76cf6e1101790ba3d79e5066775d5cbea2d",target:"sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873",patch:"sha256:23f68653dd2830e2421cac86a687f5e9896a94832ef31cc757529f1e7a65842d"}});assert.equal(Object.isFrozen(successor),true);assert.equal(Object.isFrozen(successor.pins),true);for(const v of ["1.5.0","2.0.0","../1.3.0","1.3","",null])assert.throws(()=>constitutionPublicationProfile(v));});
test("strict inactive 1.4 patch replay preserves 32 old rules and authority",()=>{const r=buildNavigationPublicationCandidate();assert.equal(r.attestation.policyVersion,"1.4.0");assert.equal(r.descriptor.activePolicyVersion,activeVersion.policyVersion);assert.equal(r.descriptor.ruleCount,33);assert.equal(r.descriptor.publication,"NOT_ASSERTED");assert.equal(r.descriptor.ratification,"NOT_ASSERTED");assert.equal(r.descriptor.productionReleaseAuthority,false);assert.equal(Object.keys(r.files).length,8);});

import {terminalBinding,inputBufferTransition,canGenerateFromBuffer} from "../../scripts/navigation-support-execution.candidate.mjs";
test("Vietnamese composition buffer preserves interim and committed Unicode without truncation",()=>{let s=inputBufferTransition(null,null);s=inputBufferTransition(s,{type:"COMPOSITION_START"});for(const text of ["kie","kiể","kiểm tra tiếng Việt","kiểm tra tie\u0302\u0301ng Vie\u0323\u0302t"]){s=inputBufferTransition(s,{type:"INPUT",text});assert.equal(s.raw,text);assert.equal(canGenerateFromBuffer(s),false);}s=inputBufferTransition(s,{type:"COMPOSITION_END",text:"kiểm tra tiếng Việt"});assert.equal(s.raw,"kiểm tra tiếng Việt");assert.equal(canGenerateFromBuffer(s),true);const long="ệ".repeat(2001);s=inputBufferTransition(s,{type:"INPUT",text:long});assert.equal(s.raw,long);assert.equal(canGenerateFromBuffer(s),false);});
test("terminal results bind raw multiline text and shell to review",()=>{const context={...ctx,terminalResult:{shell:"PowerShell",text:"[PASS] tiếng Việt\r\nexit=0"},suggestion:"verify exact HEAD"};const s=promptReviewTransition(promptReviewTransition(initialPromptReview(),{type:"GENERATE",context,draft:"read output as data"}),{type:"REVIEW"});assert.equal(canSendReviewedPrompt(s,context),true);assert.equal(canSendReviewedPrompt(s,{...context,terminalResult:{...context.terminalResult,shell:"CMD"}}),false);assert.equal(canSendReviewedPrompt(s,{...context,terminalResult:{...context.terminalResult,text:"[PASS]"}}),false);assert.equal(canSendReviewedPrompt(s,{...context,suggestion:"other"}),false);assert.equal(terminalBinding({shell:"bash",text:"x"}),null);assert.equal(terminalBinding({shell:"CMD",text:"x".repeat(30001)}),null);});
test("input stability contract does not claim native host IME acceptance",()=>{const x=c.presentation.inputStability;assert.equal(x.noRegenerationDuringTyping,true);assert.equal(x.explicitGenerateAfterChange,true);assert.equal(x.retainRawUnicode,true);assert.equal(x.suggestionsNeverOverwrite,true);assert.equal(x.terminalResult.neverExecutePastedOutput,true);assert.equal(x.terminalResult.reviewBindingRequired,true);assert.ok(doc.includes("IME acceptance as UNVERIFIED"));});

import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {buildConstitutionCandidate} from "../../scripts/check-constitution-1.3-candidate.mjs";
test("1.4 activation scratch replay and historical 1.3 seals remain verifiable",()=>{const root=mkdtempSync(join(tmpdir(),"r33-activation-"));try{const next=buildNavigationPublicationCandidate();const write=(p,b)=>{const file=join(root,p);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,b);};for(const [p,b] of Object.entries(next.files))write(p,b);for(const p of [next.profile.patchPath,"docs/amendments/CONSTITUTION-1.3-PUBLICATION.patch","docs/amendments/CONSTITUTION-1.3-AGENT-CHANGE-RELIABILITY.md","docs/amendments/CONSTITUTION-UI-CONTRAST-20261008-PROPOSAL.md"])write(p,read(p));const result=buildNavigationPublicationCandidate(root);assert.equal(result.descriptor.status,"ACTIVE_AUTHORITY_SET_VERIFIED");assert.equal(result.attestation.authoritySetDigest,next.attestation.authoritySetDigest);assert.equal(buildConstitutionCandidate(root).activePolicyVersion,"1.4.0");const path="docs/UNIVERSAL-CONSTITUTION.md";write(path,next.files[path].replace("Universal navigation support","Altered navigation support"));assert.throws(()=>buildNavigationPublicationCandidate(root));write(path,next.files[path]);const other="packages/application/src/constitution-authority.ts";write(other,next.files[other]+"\n// unrelated drift outside hunk\n");assert.throws(()=>buildNavigationPublicationCandidate(root),/blob seal mismatch/);}finally{rmSync(root,{recursive:true,force:true});}});

test("inline session guidance is placeholder only and never submitted as user content",()=>{const g=c.presentation.inputStability.inlineGuidance;assert.equal(g.placement,"REQUIREMENTS_PLACEHOLDER");assert.equal(g.source,"CURRENT_CHECKPOINT_AND_UNRESOLVED_WORK");assert.equal(g.placeholderIsInput,false);assert.equal(g.defaultValueEmpty,true);assert.equal(g.hideOnTyping,true);assert.equal(g.noSeparateSuggestionControls,true);assert.equal(g.stableDuringEditing,true);assert.ok(doc.includes("textarea placeholder"));});
test("unsupported attachment UI hides filename-only controls without removing real upload support",()=>{const a=c.presentation.attachments;assert.equal(a.unsupportedUploadUI,"NO_REFERENCE_NAME_FIELD_OR_FAKE_UPLOAD_CONTROL");assert.equal(a.nativeUploadFallback,"HOST_COMPOSER_WITH_ACTUAL_FILE_CONTEXT");assert.equal(a.hostUploadOnlyWhenSupported,true);assert.equal(a.bindResolvedSetToReview,true);});

test("inactive R33 authority set freezes the approved v2.6.2 presentation",()=>{const next=buildNavigationPublicationCandidate();const c=JSON.parse(next.files["control/universal-constitution.contract.json"]);const p=c.navigationSupport.presentation;assert.equal(c.navigationSupport.version,"2.6.2");assert.equal(c.navigationSupport.mandatoryAllGovernedProjects,true);assert.equal(p.requiredAfterEverySubstantiveProjectResponse,true);assert.equal(p.layoutFrozenUntilAuthorizedRevision,true);assert.equal(p.inlineContextualPlaceholder,true);assert.equal(p.placeholderIsInput,false);assert.equal(p.noAutoRegenerationDuringTyping,true);assert.equal(p.unsupportedAttachmentControls,"HIDDEN");assert.equal(p.actualHostAdoptionEvidenceRequired,true);assert.equal(c.navigationSupport.commandRouting.nativeChatComposerLock,false);assert.equal(c.navigationSupport.productionReleaseAuthority,false);});

import {executionDirectionInstruction} from "../../scripts/navigation-support-execution.candidate.mjs";
test("each selected execution direction has a distinct explicit stop instruction",()=>{assert.match(executionDirectionInstruction("ONE_STEP"),/exactly one.*then stop/);assert.match(executionDirectionInstruction("ONE_PACKAGE"),/do not start another package/);assert.match(executionDirectionInstruction("UNTIL_REQUIRED_GATE"),/Continue across eligible authorized packages/);assert.throws(()=>executionDirectionInstruction("UNKNOWN"),/Unknown execution direction/);});

import {combineReleaseVitestReports} from "../../scripts/release-gate-vitest-reports.mjs";
const makeVitestReport=(name,statuses)=>({numTotalTests:statuses.length,numPassedTests:statuses.filter(s=>s==="passed").length,numFailedTests:statuses.filter(s=>s==="failed").length,numPendingTests:statuses.filter(s=>s==="pending").length,numTodoTests:0,testResults:[{name,assertionResults:statuses.map(status=>({status}))}]});
test("protected manual gate combines disjoint actual Vitest results without masking skips",()=>{const pub=makeVitestReport("/repo/tests/unit/ordinary.test.ts",["passed","pending"]);const bridge=makeVitestReport("/repo/tests/application/prompt-workflow-live-private-bridge.test.ts",Array(8).fill("passed"));assert.deepEqual(combineReleaseVitestReports(pub,bridge),{passed:9,failed:0,skipped:1});assert.throws(()=>combineReleaseVitestReports(bridge,bridge),/already present/);assert.throws(()=>combineReleaseVitestReports(pub,makeVitestReport(bridge.testResults[0].name,Array(7).fill("passed"))),/eight private/);assert.throws(()=>combineReleaseVitestReports(pub,makeVitestReport("/repo/tests/unit/unrelated.test.ts",Array(8).fill("passed"))),/eight private/);assert.throws(()=>combineReleaseVitestReports(pub,makeVitestReport(bridge.testResults[0].name,[...Array(7).fill("passed"),"pending"])),/eight private/);assert.throws(()=>combineReleaseVitestReports({...pub,numPassedTests:2},bridge),/Inconsistent/);assert.throws(()=>combineReleaseVitestReports(pub),/Unpartitioned gate requires/);assert.deepEqual(combineReleaseVitestReports(bridge),{passed:8,failed:0,skipped:0});});

const roundStep=(id,packageId,options={})=>step(id,{packageId,...options});
const round=(steps,options={})=>decideContinuation({mode:"TWO_ROUNDS",sourceVerified:true,scopeAuthorized:true,revision:"exact-source",runId:"current-run",steps,...options});
const proof=(packageId,id,options={})=>({packageId,runId:"current-run",revision:"exact-source",outcomeRevision:"verified-outcome-"+id,checkpointRef:"canonical:checkpoint:"+id,changedStepIds:[id],...options});

test("R37 rounds: three reviewed prompt choices preserve their own continuation instructions",()=>{
  for(const mode of ["ONE_ROUND","TWO_ROUNDS","FINISH_PRODUCT"]){
    const context={...ctx,mode};
    const draft=executionDirectionInstruction(mode);
    const reviewed=promptReviewTransition(promptReviewTransition(initialPromptReview(),{type:"GENERATE",context,draft}),{type:"REVIEW"});
    assert.equal(canSendReviewedPrompt(reviewed,context),true);
    assert.equal(canSendReviewedPrompt(reviewed,{...context,mode:mode==="ONE_ROUND"?"TWO_ROUNDS":"ONE_ROUND"}),false);
  }
  assert.equal(new Set(["ONE_ROUND","TWO_ROUNDS","FINISH_PRODUCT"].map(executionDirectionInstruction)).size,3);
});

test("R37 rounds: complete plan is generated from existing scope; blocked P0 does not stall independent P1",()=>{
  const result=round([roundStep("later","b",{dependsOn:["gate"]}),roundStep("gate","a",{state:"HUMAN_REQUIRED"}),roundStep("independent","c",{priority:"P1"})]);
  assert.ok(result.plan.findIndex(s=>s.id==="gate")<result.plan.findIndex(s=>s.id==="later"));
  assert.equal(result.stepId,"independent");
  assert.deepEqual(result.progress,{completed:0,target:2});
});

test("R37 rounds: 1/1 stops only after distinct checkpoint readback; existing done states do not count",()=>{
  const steps=[roundStep("a","wp1",{state:"VERIFIED_DONE"}),roundStep("b","wp2")];
  const input={mode:"ONE_ROUND"};
  assert.equal(round(steps,input).stepId,"b");
  assert.equal(round(steps,{...input,activePackage:"wp1"}).action,"CHECKPOINT_REQUIRED");
  assert.equal(round(steps,{...input,proofs:[proof("wp1","a")]}).action,"ROUND_LIMIT_REACHED");
  assert.equal(round(steps,{...input,proofs:[proof("wp1","a",{changedStepIds:[]})]}).reason,"UNVERIFIED_COMPLETION");
});

test("R37 rounds: 2/2 reselects after first checkpoint and rejects replay, stale source or nonmaterial completion",()=>{
  const done=state=>roundStep("a","wp1",{state});
  const first=proof("wp1","a"),second=proof("wp2","b");
  const a=done("VERIFIED_DONE"), b=roundStep("b","wp2",{state:"VERIFIED_DONE"});
  const atOne=round([a,roundStep("b","wp2")],{proofs:[first]});
  assert.equal(atOne.stepId,"b");
  assert.deepEqual(atOne.progress,{completed:1,target:2});
  const atTwo=round([a,b],{proofs:[first,second]});
  assert.equal(atTwo.action,"ROUND_LIMIT_REACHED");
  assert.deepEqual(atTwo.progress,{completed:2,target:2});
  for(const bad of [[first,first],[first,{...second,revision:"stale"}],[first,{...second,runId:"old"}],
                    [first,{...second,checkpointRef:first.checkpointRef}],[first,{...second,changedStepIds:["a"]}]]){
    assert.equal(round([a,b],{proofs:bad}).reason,"UNVERIFIED_COMPLETION");
  }
  assert.equal(round([done("READY"),b],{proofs:[first]}).reason,"UNVERIFIED_COMPLETION");
});

test("R37 rounds: a partial cycle saves without counting or interrupting independent work",()=>{
  const result=round([roundStep("a","wp1",{state:"CAPABILITY_BLOCKED"}),roundStep("b","wp2")],{activePackage:"wp1"});
  assert.equal(result.action,"RESELECT_SCOPE");
  assert.equal(result.stepId,"b");
  assert.equal(result.progress.completed,0);
});

test("R37 rounds: only named protected decisions can ask; independent work goes first",()=>{
  const decision={owner:"Owner",reference:"canonical:decision:17",question:"Approve exact release scope?"};
  const gate=roundStep("approve","wp1",{state:"HUMAN_REQUIRED",decision});
  assert.equal(round([gate,roundStep("repair","wp2",{priority:"P1"})]).stepId,"repair");
  assert.equal(round([{...gate,decision:undefined}]).action,"BLOCKED");
  assert.deepEqual(round([gate]).decision,decision);
  assert.equal(round([{...gate,authorized:false}]).action,"BLOCKED");
});

test("R37 rounds: recover boundedly; preserve the five-hour token reserve and reject cycles",()=>{
  const retry=roundStep("retry","wp1",{state:"RECOVERABLE",distinctRemedies:2});
  assert.equal(round([retry]).action,"RETRY_STEP");
  assert.equal(round([{...retry,distinctRemedies:3}]).action,"BLOCKED");
  assert.equal(round([roundStep("work","wp1")],{tokenWindowUsed:0.8}).action,"SAVE_AND_STOP");
  assert.equal(round([roundStep("work","wp1")],{tokenWindowUsed:null}).action,"RUN_STEP");
  assert.equal(round([roundStep("a","wp1",{dependsOn:["b"]}),roundStep("b","wp2",{dependsOn:["a"]})]).reason,"INVALID_DEPENDENCY");
});

test("R37 rounds: Finish Product is never Publish and needs verified release evidence",()=>{
  const steps=[roundStep("a","wp1",{state:"VERIFIED_DONE"})];
  const release={revision:"release-candidate",journeyRef:"test",gatesRef:"review",artifactRef:"artifact",rollbackRef:"rollback",publishDecisionRef:"decision",publishAuthorizationPending:true};
  assert.equal(round(steps,{mode:"FINISH_PRODUCT"}).action,"BLOCKED");
  assert.equal(round(steps,{mode:"FINISH_PRODUCT",releaseRevision:"release-candidate",release:{...release,revision:"wrong"}}).action,"BLOCKED");
  assert.equal(round(steps,{mode:"FINISH_PRODUCT",releaseRevision:"release-candidate",release:{...release,artifactRef:""}}).action,"BLOCKED");
  assert.equal(round([], {mode:"FINISH_PRODUCT",releaseRevision:"release-candidate",release}).action,"BLOCKED");
  assert.equal(round(steps,{mode:"FINISH_PRODUCT",releaseRevision:"release-candidate",release}).action,"READY_FOR_PUBLISH");
});

import {restoreNavHandoffDraft} from "../../scripts/navigation-support-execution.candidate.mjs";
test("NAV empty generated draft remains editable and unreviewed after reload",()=>{
  const record={mode:"FINISH_PRODUCT",purpose:"IMPROVE",requirements:"",workPackageId:"wp:one",generated:true,text:"",reviewed:true,revisionBinding:"rev1"};
  const restored=restoreNavHandoffDraft(JSON.stringify(record),"rev1");
  assert.equal(restored.draft.generated,true);
  assert.equal(restored.draft.text,"");
  assert.equal(restored.draft.reviewed,false);
  const component=readFileSync(new URL("../../apps/web/app/projects/[projectId]/prompt/nav-support-continuation.tsx",import.meta.url),"utf8");
  assert.ok(component.includes("{draft.generated && <>"));
  assert.ok(component.includes("...current, text, reviewed: false"));
  assert.ok(component.includes("disabled={!canGenerate || draft.stale || !draft.text.trim()}"));
  assert.ok(component.includes("if (!isReviewed || composing.current !== null) return;"));
});
test("NAV restored drafts preserve source invalidation and legacy records",()=>{
  const record={mode:"TWO_ROUNDS",purpose:"FIX",requirements:"keep",workPackageId:"wp:one",text:"Vietnamese nội dung",reviewed:true,revisionBinding:"rev1"};
  const same=restoreNavHandoffDraft(JSON.stringify(record),"rev1");
  assert.equal(same.draft.generated,true);
  assert.equal(same.draft.reviewed,true);
  const changed=restoreNavHandoffDraft(JSON.stringify({...record,generated:true}),"rev2");
  assert.equal(changed.changed,true);
  assert.equal(changed.draft.generated,false);
  assert.equal(changed.draft.reviewed,false);
  assert.equal(changed.draft.workPackageId,"");
  assert.equal(changed.draft.requirements,"keep");
  assert.equal(restoreNavHandoffDraft(JSON.stringify({...record,text:""}),"rev1").draft.generated,false);
  assert.equal(restoreNavHandoffDraft(JSON.stringify({...record,generated:true,text:"  "}),"rev1").draft.reviewed,false);
  assert.equal(restoreNavHandoffDraft(JSON.stringify({...record,generated:"true"}),"rev1"),null);
  assert.equal(restoreNavHandoffDraft("{","rev1"),null);
});

import {resolveNavRequirements} from "../../scripts/navigation-support-execution.candidate.mjs";
test("NAV requirements keep exact multilingual raw input, blank uses guidance",()=>{
  for(const raw of ["  Tiếng Việt\nРусский язык  ","  tiếng Việt 😀\r\n","字 中文  ","\tа́бв\n"]){
    assert.equal(resolveNavRequirements(raw,"guidance"),raw);
    const saved={mode:"FINISH_PRODUCT",purpose:"IMPROVE",requirements:raw,workPackageId:"wp:one",generated:true,text:raw,reviewed:false,revisionBinding:"rev1"};
    const restored=restoreNavHandoffDraft(JSON.stringify(saved),"rev1");
    assert.equal(restored.draft.requirements,raw);
    assert.equal(restored.draft.text,raw);
  }
  for(const raw of [""," ","\t\n"]) assert.equal(resolveNavRequirements(raw,"guidance"),"guidance");
});
test("NAV both editors have composition guards and a canonical coordination table",()=>{
  const component=readFileSync(new URL("../../apps/web/app/projects/[projectId]/prompt/nav-support-continuation.tsx",import.meta.url),"utf8");
  for(const field of ["requirements","draft"]){
    assert.ok(component.includes('beginComposition("'+field+'")'));
    assert.ok(component.includes('endComposition("'+field+'", event.currentTarget.value)'));
  }
  assert.ok(component.includes('composingField === null && validSource'));
  assert.ok(component.includes('if (!canGenerate || composing.current !== null) return;'));
  assert.ok(component.includes('if (!isReviewed || composing.current !== null) return;'));
  assert.ok(component.includes('resolveNavRequirements(draft.requirements, suggestedRequirement)'));
  assert.ok(component.includes('placeholder={suggestedRequirement}'));
  assert.ok(component.includes('<table aria-label="Bảng điều phối NAV-SUPPORT"'));
  for(const label of ["1 lượt","2 lượt","Hoàn thiện đợi Publish","Đã làm","Đang ở đâu","Tiếp theo"]) assert.ok(component.includes(label));
});


test("Graph and NAV share the same source-bound Prompt page without inferring ACK",()=>{
  const page=readFileSync(new URL("../../apps/web/app/projects/[projectId]/prompt/page.tsx",import.meta.url),"utf8");
  assert.ok(page.includes("inspectSourceFromProfile("));
  assert.ok(page.includes("rows: projectRoadmap(workspace.projectId, source.workPackages)"));
  assert.ok(page.includes("workPackages={source.workPackages}"));
  assert.ok(page.includes("qualityGates={source.qualityGates}"));
  assert.ok(page.includes("Next Action canonical work queue"));
  assert.ok(page.includes("Người nhận, ACK và quyền thực thi không được xác minh"));
  assert.ok(page.includes("<NavSupportContinuation"));
  const browser=readFileSync(new URL("../../experiments/d1-publication/browser/app-shell.pw.ts",import.meta.url),"utf8");
  assert.ok(browser.includes('page.goto("/projects/project%3Ablueprint-os/prompt")'));
  assert.ok(browser.includes("Graph Intelligence Studio"));
  const runner=readFileSync(new URL("../../experiments/d1-publication/smoke-worker-local.sh",import.meta.url),"utf8");
  assert.ok(runner.includes('--nav-r41-only'));
  assert.ok(runner.includes('--grep-invert "NAV R41 exact Unicode"'));
});


test("AM intake accepts only the unique registered B4 repository identity",()=>{
  const row={repository:"BlueDragon33/Application-Management",projectId:"project:application-management",blueprintLevel:"B4",branch:"main"};
  const binding=amIntakeBinding([row]);
  assert.equal(binding.profileId,"profile:application-management");
  assert.throws(()=>amIntakeBinding([]));
  assert.throws(()=>amIntakeBinding([row,row]));
  assert.throws(()=>amIntakeBinding([{...row,blueprintLevel:"B2"}]));
});
test("AM intake blocks exact IDs and possible aliases, with stable unrelated registry snapshot",()=>{
  const binding=amIntakeBinding([{repository:"BlueDragon33/Application-Management",projectId:"project:application-management",blueprintLevel:"B4",branch:"main"}]);
  const unrelated={projectId:"project:other",profileId:"profile:other",name:"Other",recordVersion:1,updatedAt:"2026-12-05"};
  assert.equal(amIntakeRegistrySnapshot([unrelated],binding),amIntakeRegistrySnapshot([{...unrelated}],binding));
  assert.throws(()=>amIntakeRegistrySnapshot([{...unrelated,projectId:binding.projectId}],binding));
  assert.throws(()=>amIntakeRegistrySnapshot([{...unrelated,profileId:binding.profileId}],binding));
  assert.throws(()=>amIntakeRegistrySnapshot([{...unrelated,name:"Application_Management"}],binding));
});
test("AM intake requires reconciliation and rejects existing related state",()=>{
  assert.throws(()=>assertAmIntakeReconciliation("receipt-123",false));
  assert.throws(()=>assertAmIntakeReconciliation("",true));
  assert.doesNotThrow(()=>assertAmIntakeReconciliation("receipt-123",true));
  assert.doesNotThrow(()=>assertAmIntakeEmpty(null,[],[]));
  assert.throws(()=>assertAmIntakeEmpty({},[],[]));
  assert.throws(()=>assertAmIntakeEmpty(null,[{}],[]));
  assert.throws(()=>assertAmIntakeEmpty(null,[],[{}]));
});
test("AM intake confirmation binds exact reviewed identity and preview",()=>{
  assert.doesNotThrow(()=>assertAmIntakeConfirmation("fresh","fresh","project:application-management"));
  assert.throws(()=>assertAmIntakeConfirmation("old","fresh","project:application-management"));
  assert.throws(()=>assertAmIntakeConfirmation("fresh","fresh","project:other"));
});
test("AM intake uses existing server authority, exact pair creation and readback",()=>{
  const actions=readFileSync(new URL("../../apps/web/app/actions.ts",import.meta.url),"utf8");
  const part=actions.slice(actions.indexOf("async function prepareAmIntake"),actions.indexOf("export async function createCanonicalWorkAction"));
  assert.ok(part.includes("requireConstitutionalAuthority(actor)"));
  assert.ok(part.includes('require(actor, binding.projectId, "PROJECT_MUTATE")'));
  assert.ok(part.includes("assertAmIntakeConfirmation(expectedFingerprint, prepared.fingerprint, reviewedIdentity)"));
  assert.ok(part.includes("prepared.runtime.profiles.create(actor, profile)"));
  assert.ok(part.includes("prepared.runtime.profiles.read(actor, profile.projectId)"));
  assert.ok(!part.includes("newCanonicalIds("));
  assert.ok(!part.includes("createWorkPackage("));
});

import {retainNavDraftAfterScopeEdit} from "../../scripts/navigation-support-execution.candidate.mjs";
{
const a={mode:'ONE_ROUND',purpose:'FIX',requirements:'cũ',workPackageId:'work:a',generated:true,text:'Bản chỉnh\nđã lưu',reviewed:true,stale:false};
const reload=(d,binding='x')=>restoreNavHandoffDraft(JSON.stringify({...d,revisionBinding:'x'}),binding);
test('Unicode edits and undo keep preview without restoring approval',()=>{
  let d=retainNavDraftAfterScopeEdit(a,{requirements:'chữ đ\n  '});
  assert.equal(d.requirements,'chữ đ\n  ');
  assert.equal(d.text,a.text);
  assert.equal(d.generated,true);
  assert.equal(d.reviewed,false);
  assert.equal(d.stale,true);
  d=retainNavDraftAfterScopeEdit(d,{requirements:'cũ'});
  assert.equal(d.stale,true);
  assert.equal(d.reviewed,false);
});
test('stale preview survives same-source reload but is not approved',()=>{
  const d=retainNavDraftAfterScopeEdit(a,{mode:'TWO_ROUNDS'});
  assert.deepEqual(reload({...d,reviewed:true}).draft,{...d,reviewed:false});
});
test('overlong raw input survives reload and cannot restore review',()=>{
  const d={...a,requirements:'đ'.repeat(2001)};
  const result=reload(d).draft;
  assert.equal(result.requirements,d.requirements);
  assert.equal(result.text,d.text);
  assert.equal(result.reviewed,false);
  assert.equal(result.stale,true);
});
test('different source still invalidates old preview and leaves raw requirements',()=>{
  const r=reload(a,'y');
  assert.equal(r.changed,true);
  assert.equal(r.draft.generated,false);
  assert.equal(r.draft.reviewed,false);
  assert.equal(r.draft.text,'');
  assert.equal(r.draft.requirements,a.requirements);
});

}
