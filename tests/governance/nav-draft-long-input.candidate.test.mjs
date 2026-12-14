import test from "node:test";
import assert from "node:assert/strict";
import { retainNavDraftAfterScopeEdit, restoreNavHandoffDraft } from "../../scripts/navigation-support-execution.candidate.mjs";
const binding = "fixture:exact-revision";
const prior = { mode:"FINISH_PRODUCT", purpose:"IMPROVE", requirements:"ngắn", workPackageId:"case:fixture", generated:true, text:"Bản bàn giao đã sửa bằng tay", reviewed:true, stale:false };
for (const raw of ["x".repeat(40001), String.fromCharCode(0).repeat(50000), "Tiếng Việt 🐟".repeat(5500)]) {
  test("session reload retains exactly " + raw.length + " input units and invalidates review", () => {
    const changed = retainNavDraftAfterScopeEdit(prior,{requirements:raw});
    const restored = restoreNavHandoffDraft(JSON.stringify({...changed,revisionBinding:binding}),binding);
    assert.deepEqual(restored,{draft:{...prior,requirements:raw,stale:true,reviewed:false},changed:false});
  });
}
test("a real revision change preserves requirements but invalidates old prompt and selected work", () => {
  const raw="v".repeat(40001);
  const restored=restoreNavHandoffDraft(JSON.stringify({...prior,requirements:raw,revisionBinding:binding}),"new");
  assert.deepEqual(restored,{draft:{...prior,requirements:raw,workPackageId:"",stale:false,reviewed:false,generated:false,text:""},changed:true});
});
test("reject non-string input or an over-limit generated prompt", () => {
  for (const draft of [{...prior,requirements:{}},{...prior,text:"x".repeat(40001)}]) {
    assert.equal(restoreNavHandoffDraft(JSON.stringify({...draft,revisionBinding:binding}),binding),null);
  }
});
