import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessProductSlice} from './product-quality.mjs';
const loopInput=JSON.parse(readFileSync(new URL('./compass-case.json',import.meta.url),'utf8'));
test('real PR418 report projection retains source and native claims but not browser acceptance',()=>{let r=assessProductSlice({loopInput});assert.equal(r.loop.state,'MISSING_SCOPED_EVIDENCE');assert.deepEqual(r.loop.checks.map(c=>c.state),['REPORTED_MET','REPORTED_MET','UNVERIFIED']);assert.equal(r.loop.canonicalClosure,false);assert.equal(r.loop.next,'existing-independent-review')});
test('real PR418 does not have a frozen weighted rubric or authenticated release evidence',()=>{let r=assessProductSlice({loopInput});assert.equal(r.quality,null);assert.equal(r.status,'MISSING_FROZEN_RUBRIC_AND_MEASUREMENTS');assert.equal(r.releaseReadiness,'NOT_DETERMINED')});
