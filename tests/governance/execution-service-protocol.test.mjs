import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateExecutionBoundaryProtocol} from "../../scripts/check-execution-service-protocol.mjs";
const read=x=>JSON.parse(readFileSync(x,"utf8"));
const p=read("control/execution-service-protocol.v1.json");
const services=read("control/private-execution-service-onboarding.v1.json");
const law=read("control/universal-constitution-version.json");
const check=x=>validateExecutionBoundaryProtocol(x,services,law);
test("contract maps exactly three separately staged private repos to Hub policy",()=>{assert.deepEqual(check(p),[]);assert.equal(p.services.length,3);assert.equal(p.deployment.productionAuthority,false);});
test("no source/workflow/canonical digest may be dropped from a signed handoff",()=>{const x=structuredClone(p);x.wire.gatewayDispatchFields=x.wire.gatewayDispatchFields.filter(k=>k!=="canonicalDigest");assert.ok(check(x).some(v=>v.includes("pinned source")));});
test("cannot grant Production, Quality Gate or claim a live private credential bridge",()=>{const x=structuredClone(p);x.deployment.productionAuthority=true;x.deployment.authenticationState="LIVE";x.durability.qualityGatePassed=true;assert.ok(check(x).length>0);});
test("service roles cannot be swapped to fake an authority",()=>{const x=structuredClone(p);x.services[0].repository=x.services[1].repository;assert.ok(check(x).some(v=>v.includes("misassigned")));});
test("no shell-capable or unbounded inspect grant may be introduced",()=>{const x=structuredClone(p);x.wire.allowedModes=["inspect-scoped","edit-scoped"];x.wire.budgets.maxFiles=200;assert.ok(check(x).some(v=>v.includes("unbounded")));});
test("claimed canonical DB outside Hub is invalid",()=>{const x=structuredClone(p);x.durability.canonicalDatabaseOwner="BlueDragon33/Software-Blueprint-QA-Worker";assert.ok(check(x).some(v=>v.includes("authority escalation")));});

test("candidate specification follows the exact constitutional version without certifying service adoption",()=>{assert.equal(p.constitution.policyVersion,law.policyVersion);assert.equal(p.status,"candidate-integration-contract");assert.equal(p.deployment.authenticationState,"NOT_CONFIGURED");assert.equal(p.deployment.privateCrossRepoCredentialBridge,"NOT_CONFIGURED");assert.equal(p.deployment.previewServiceToServiceE2E,"NOT_VERIFIED");assert.equal(p.durability.qualityGatePassed,false);assert.equal(p.durability.completionReceiptIssued,false);assert.equal(p.durability.productionAuthorized,false);assert.equal(p.deployment.productionAuthority,false);});
test("rejects historical or unsupported contract policy as current",()=>{for(const version of ["1.3.0","9.9.9"]){const x=structuredClone(p);x.constitution.policyVersion=version;assert.ok(check(x).includes("unauthorized contract owner/policy"));}});
