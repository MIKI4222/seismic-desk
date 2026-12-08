import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_POLICY, REGIONS, catalogEvent, eventId, policy, reviewUrl } from "../src/domain.js";

test("encodes exact policy units for GenVM and supports wrapped longitude",()=>{
  assert.deepEqual(policy(DEFAULT_POLICY),{bounds:[1500000,450000,1750000,600000],magnitude:750,age:86400,stability:60,originMs:0});
  const wrapped=policy({...DEFAULT_POLICY,bounds:REGIONS.dateline.bounds.map(String), origin:"2025-07-01"});
  assert.deepEqual(wrapped.bounds,[1700000,-300000,-1600000,350000]);
  assert.equal(wrapped.originMs,1751328000000);
  assert.deepEqual(policy({...DEFAULT_POLICY,magnitude:"7.54",bounds:["160.2395","52.4948","170","60"]}).bounds,[1602395,524948,1700000,600000]);
});
test("rejects unusable thresholds, reversed latitude and arbitrary lookup URLs",()=>{
  assert.throws(()=>policy({...DEFAULT_POLICY,magnitude:"7.535"}));
  assert.throws(()=>policy({...DEFAULT_POLICY,stability:"0"}));
  assert.throws(()=>policy({...DEFAULT_POLICY,age:"86401"}));
  assert.throws(()=>policy({...DEFAULT_POLICY,bounds:["0","45","1","30"]}));
  assert.throws(()=>eventId("https://example.test/event"));
  assert.equal(reviewUrl(eventId(" US6000QW60 ")),"/review?event=us6000qw60");
});
test("keeps earthquake points only and rejects malformed coordinates",()=>{
  const event={type:"Feature",id:"us6000qw60",properties:{type:"earthquake",mag:8.8,time:1753831492483},geometry:{type:"Point",coordinates:[160.2395,52.4948,35]}};
  assert.equal(catalogEvent(event).latitude,52.4948);
  assert.equal(catalogEvent({...event,properties:{...event.properties,type:"quarry blast"}}),null);
  assert.equal(catalogEvent({...event,geometry:{type:"Point",coordinates:[10,91]}}),null);
});
