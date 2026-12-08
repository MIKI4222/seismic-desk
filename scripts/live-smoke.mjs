import assert from "node:assert/strict";
import { checkpoint,evaluateGate,getEvent,getFeed,receipt } from "../src/chain.js";
import { DEFAULT_POLICY, RECEIPTS, REFERENCE, REGIONS, WALLET, policy } from "../src/domain.js";

const [feed,item,cp,receipts]=await Promise.all([
  getFeed("week"),getEvent(REFERENCE.id),checkpoint(REFERENCE.id),Promise.all(RECEIPTS.map(entry=>receipt(entry.hash))),
]);
assert.ok(Number(feed.generated)>0);
assert.equal(item.id,REFERENCE.id);
assert.equal(cp.status,"reviewed");
assert.ok(BigInt(cp.sequence)>=2n);
assert.ok(Number(cp.observed_stability_seconds)>=60);
assert.ok(receipts.every(tx=>tx.finalized&&tx.success&&tx.sender.toLowerCase()===WALLET.toLowerCase()));
assert.equal(await evaluateGate(item.id,"0",policy(DEFAULT_POLICY)),"checkpoint_changed");
const affirmative=await evaluateGate(item.id,cp.sequence,policy(DEFAULT_POLICY));
if(affirmative==="stale"){
  console.log("Historical checkpoint expired. The contract correctly requires a fresh observation.");
}else{
  assert.equal(affirmative,"trigger_eligible");
  assert.equal(await evaluateGate(item.id,cp.sequence,policy({...DEFAULT_POLICY,magnitude:"9"})),"below_threshold");
  assert.equal(await evaluateGate(item.id,cp.sequence,policy({...DEFAULT_POLICY,bounds:REGIONS.southeastAsia.bounds.map(String)})),"outside_region");
}
console.log(JSON.stringify({catalogEvents:feed.events.length,referenceSequence:cp.sequence,stability:cp.observed_stability_seconds,affirmative,verifiedWalletReceipts:receipts.length}));
