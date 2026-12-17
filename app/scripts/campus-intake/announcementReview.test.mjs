import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { createAnnouncementReview } from './announcementReview.mjs'
const secret='synthetic-test-key-not-a-real-credential-123'
const now=Date.parse('2026-12-08T08:00:00Z')
const source={id:'fixture-club',reuseApproved:true,publicOrigins:['https://example.org','https://luma.com']}
const block=['Event: Workshop','Organizer: Fixture Club','Location: Heafey 243','Starts: 2026-12-09T18:00:00-08:00','Ends: 2026-12-09T19:00:00-08:00','Audience: public','Status: scheduled','Event ID: event-1','Public URL: https://example.org/events/workshop'].join('\n')
const payload=(blocks=[block],overrides={})=>JSON.stringify({version:1,sourceId:source.id,deliveryId:'delivery-1',issuedAt:new Date(now).toISOString(),blocks,...overrides})
const sig=raw=>'sha256='+createHmac('sha256',secret).update(raw).digest('hex')
const make=()=>createAnnouncementReview({sources:[source],secret,clock:()=>now})
const run=(review,raw)=>review(raw,sig(raw))
test('valid authorized envelope reaches existing review shape without publication',()=>{
  const out=run(make(),payload())
  assert.equal(out.complete,false)
  assert.equal(out.records.length,1)
  assert.equal(out.records[0].reviewState,'held')
  assert.equal(out.records[0].occurrenceKey,'fixture-club:event-1')
  assert.equal(out.records[0].date,'2026-12-09')
  assert.equal(out.records[0].start,'18:00')
  assert.equal(out.records[0].end,'19:00')
  assert.ok(out.records[0].reasons.includes('announcement-authority-review'))
  assert.ok(!JSON.stringify(out).includes('delivery-1'))
})
test('signature tampering, unapproved sources, replay window and extra envelope fields fail closed',()=>{
  const review=make(),raw=payload()
  assert.throws(()=>review(raw+' ',sig(raw)),/signature/)
  for(const x of [{sourceId:'unknown'},{from:'someone@example.org'},{issuedAt:new Date(now-300001).toISOString()},{issuedAt:new Date(now+1).toISOString()}])assert.throws(()=>run(review,payload([block],x)))
  assert.throws(()=>createAnnouncementReview({sources:[{...source,reuseApproved:false}],secret}),/approved/)
})
test('repeated delivery and independent forwards have stable evidence without new canonical IDs',()=>{
  const review=make(),one=run(review,payload())
  assert.equal(run(review,payload()).duplicateDelivery,true)
  const two=run(review,payload([block],{deliveryId:'another-forward'}))
  assert.equal(one.records[0].evidenceFingerprint,two.records[0].evidenceFingerprint)
  assert.equal(one.records[0].occurrenceKey,two.records[0].occurrenceKey)
})
test('unknown start and end remain held; no invented time or inferred drop-in',()=>{
  const out=run(make(),payload([block.replace('2026-12-09T18:00:00-08:00','unknown').replace('2026-12-09T19:00:00-08:00','unknown')]))
  assert.equal(out.records[0].start,null)
  assert.equal(out.records[0].end,null)
  assert.ok(out.records[0].reasons.includes('start-unavailable'))
  assert.ok(out.records[0].reasons.includes('end-unavailable'))
})
test('private invitations, personal addresses, private links and extra fields are rejected',()=>{
  const bad=[block.replace('Audience: public','Audience: members only'),block.replace('Event: Workshop','Event: Private invite'),block.replace('Organizer: Fixture Club','Organizer: name@example.org'),block.replace('/events/workshop','/invite/secret'),block.replace('/events/workshop','/events/workshop?token=private'),block.replace('https://example.org','https://evil.example'),block+'\nTo: student@example.org',block.replace('Event ID: event-1','Event ID: unknown').replace('Status: scheduled','Status: unknown')]
  const out=run(make(),payload(bad))
  assert.equal(out.rejected,bad.length)
  assert.equal(out.records.length,0)
  assert.ok(!JSON.stringify(out).includes('example.org'))
})
test('corrections and cancellations keep source identity, and conflicts are held',()=>{
  const out=run(make(),payload([block,block.replace('19:00:00','20:00:00'),block.replace('Status: scheduled','Status: canceled')]))
  assert.equal(out.records.length,3)
  assert.ok(out.records.every(r=>r.occurrenceKey==='fixture-club:event-1'&&r.reviewState==='held'&&r.reasons.includes('source-record-conflict')))
  assert.ok(out.records.some(r=>r.reasons.includes('canceled')))
})
test('same event on two allowed origins remains a conflict; no arbitrary link trust',()=>{
  const out=run(make(),payload([block,block.replace('https://example.org/events/workshop','https://luma.com/workshop')]))
  assert.equal(out.records.length,2)
  assert.ok(out.records.every(r=>r.reasons.includes('source-record-conflict')))
})
test('oversized body or too many blocks fail closed',()=>{
  const review=make()
  assert.throws(()=>run(review,payload(Array(51).fill(block))))
  assert.throws(()=>run(review,payload(['x'.repeat(65000)])))
})

test('rejects encoded invitation paths and personal addresses in evidence links', () => {
  for (const path of ['%69nvite/session', 'events/student@example.org', 'events/student%40example.org']) {
    assert.equal(run(make(), payload([block.replace('events/workshop', path)])).rejected, 1)
  }
})
