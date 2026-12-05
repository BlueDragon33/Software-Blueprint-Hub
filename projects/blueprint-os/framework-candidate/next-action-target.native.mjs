import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextWorkspaceHref} from './next-action-navigation.mjs';
const p='project:blueprint-os';
const gate='gate:platform:compatibility';
const work='work-package:academic:recovery';
const base='/projects/project%3Ablueprint-os/';
for(const kind of ['define-gate','resolve-failed-gate','review-candidate','prepare-gate']){
 test(kind+' targets exact gate',()=>{const u=new URL(nextWorkspaceHref(p,kind,gate),'https://example.test');assert.equal(u.pathname,base+'quality');assert.equal(u.searchParams.get('gate'),gate)});
}
test('blocked work goes to its exact Roadmap anchor',()=>assert.equal(nextWorkspaceHref(p,'unblock-work',work),base+'roadmap#'+encodeURIComponent('work-'+work)));
test('reserved characters remain data within scoped path',()=>{const id='gate:sample?x=1&gate=other#fragment';const u=new URL(nextWorkspaceHref(p,'review-candidate',id),'https://example.test');assert.equal(u.pathname,base+'quality');assert.equal(u.searchParams.get('gate'),id);assert.equal(u.searchParams.size,1);assert.equal(u.hash,'')});
test('invalid explicit target does not fall back to another record',()=>{for(const t of ['', ' ', 'x'.repeat(513), 42])assert.equal(nextWorkspaceHref(p,'resolve-failed-gate',t),null)});
test('legacy navigation remains scoped without a target',()=>assert.equal(nextWorkspaceHref(p,'unblock-work'),base+'roadmap'));
test('prompt and release remain their existing navigation actions',()=>{assert.equal(nextWorkspaceHref(p,'continue-work',work),base+'prompt');assert.equal(nextWorkspaceHref(p,'verify-release',null),base+'release-orchestration')});
test('unknown action and foreign URL remain rejected',()=>{assert.equal(nextWorkspaceHref(p,'constructor',gate),null);assert.equal(nextWorkspaceHref('https://example.test','review-candidate',gate),null)});
