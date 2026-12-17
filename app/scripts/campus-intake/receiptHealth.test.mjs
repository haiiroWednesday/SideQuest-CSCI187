import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectAnnouncementReceipt } from './receiptHealth.mjs'
const checkedAt = '2026-12-15T18:00:00.000Z', now = new Date('2026-12-15T18:01:00.000Z')
const id = 'scu-acmw-archive', other = 'scu-cah-archive'
const registry = { sources: [{id}, {id:other}] }
const row = { id, status:'received', snapshot:{records:[{title:'Fixture'}]} }
const receipt = (results=[row], fields={}) => ({version:1,published:0,checkedAt,results,...fields})
const inspect = (results,fields={},time=now) => inspectAnnouncementReceipt(receipt(results,fields),registry,time)
test('fresh receipt preserves valid and partial sources, accepts historical receipt shape without publication marker',()=>{
  const rows=inspect([row,{...row,id:other,status:'partial'}]); assert.ok(rows.every(r=>r.usable))
  assert.deepEqual(rows.map(r=>r.health.status),['received','partial'])
  assert.equal(rows[0].health.ageMinutes,1); assert.equal(rows[0].health.candidates,1)
  assert.equal(inspect([row],{published:undefined})[0].usable,true)
})
test('stale receipts cannot generate current leads and six hour boundary remains usable',()=>{
  assert.equal(inspect([row],{},new Date('2026-12-16T00:00:00.000Z'))[0].usable,true)
  const old=inspect([row],{},new Date('2026-12-16T00:00:00.001Z'))[0]
  assert.equal(old.usable,false);assert.equal(old.health.status,'stale-receipt');assert.equal(old.health.candidates,null)
})
test('contradictory per-source timestamp is isolated from other valid sources',()=>{
  for(const bad of [{...row,checkedAt:'2026-12-15'},{...row,snapshot:{...row.snapshot,checkedAt:'private@example.invalid'}},{...row,checkedAt:null}]){
    const rows=inspect([bad,{...row,id:other}]); assert.equal(rows[0].health.status,'invalid-receipt');assert.equal(rows[1].usable,true)
    assert.doesNotMatch(JSON.stringify(rows.map(r=>r.health)),/private@example/)
  }
})
test('duplicate source records are both withheld and unknown IDs are redacted',()=>{
  const rows=inspect([row,{...row},{...row,id:'private@example.invalid'},null,{...row,id:other}])
  assert.deepEqual(rows.map(r=>r.health.status),['duplicate-receipt','duplicate-receipt','unavailable','unavailable','received'])
  assert.equal(rows.filter(r=>r.usable).length,1); assert.doesNotMatch(JSON.stringify(rows.map(r=>r.health)),/private@example/)
})
test('malformed and oversized source results are not reported as received',()=>{
  for(const bad of [{...row,status:'unknown'},{...row,snapshot:null},{...row,snapshot:{records:{}}},{...row,snapshot:{records:Array(1001).fill({})}}]) assert.equal(inspect([bad])[0].health.status,'invalid-receipt')
  assert.equal(inspect([{id,status:'failed'}])[0].health.status,'unavailable')
})
test('invalid batch timestamps, publication flags, source counts or registry are rejected',()=>{
  for(const fields of [{checkedAt:'2026-12-15'},{checkedAt:'2026-02-30T18:00:00.000Z'},{checkedAt:'2026-12-15T18:02:00.000Z'},{published:1},{published:null},{version:2},{results:[]},{results:Array(21).fill(row)}]) assert.throws(()=>inspect([row],fields),/Invalid independent/)
  assert.throws(()=>inspectAnnouncementReceipt(receipt(),{sources:[{id},{id}]},now),/Invalid registry/)
})
