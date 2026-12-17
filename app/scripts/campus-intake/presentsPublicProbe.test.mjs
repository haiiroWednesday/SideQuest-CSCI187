import test from 'node:test'
import assert from 'node:assert/strict'
import { probePresentsPublic } from './presentsPublicProbe.mjs'
const now = new Date('2026-12-15T18:00:00Z')
const urls = {
 'test-3-1h2q':['images-2027-32k3l8','Images 2027','Louis B. Mayer','2027-02-05T04:00:00Z'],
 'test-2-nriz':['winter-one-act-festival-lbpfni','Winter One Act Festival','Fess Parker Studio Theatre','2027-02-13T22:00:00Z'],
 'test-1-4vd3':['faculty-recital-series-carl-schultz-ttzqs6','Faculty Recital Series: Carl Schultz','Music Recital Hall','2027-01-23T03:30:00Z'],
}
const response = body => new Response(body,{headers:{'content-type':'text/html'}})
const listing = slug => response('<a class="other-event-box-link" href="/event/'+slug+'">Show</a>')
const detail = (url, item, overrides={}) => response('<script type="application/ld+json">'+JSON.stringify({'@type':'Event',url,name:item[1],location:{name:item[2]},startDate:item[3],endDate:'2027-02-13T23:00:00Z',eventStatus:'https://schema.org/EventScheduled',eventAttendanceMode:'https://schema.org/OfflineEventAttendanceMode',...overrides})+'</script>')
function fixture(url) {
 const key=url.split('/').pop()
 return urls[key]?listing(urls[key][0]):detail(url,Object.values(urls).find(row=>row[0]===key))
}
test('probe reads exactly six approved public pages and reports held evidence only',async()=>{
 const calls=[]
 const report=await probePresentsPublic({approvedRead:true,now,fetchImpl:async(url,request)=>{calls.push(url);assert.equal(request.redirect,'error');return fixture(url)}})
 assert.equal(calls.length,6);assert.equal(report.published,0)
 assert.deepEqual(report.results.map(r=>r.status),['verified','verified','verified'])
 assert.ok(report.results.every(r=>r.end===null&&r.reviewState==='held'))
})
test('unavailable, unindexed and changed evidence remain distinct, no raw errors returned',async()=>{
 const report=await probePresentsPublic({approvedRead:true,now,fetchImpl:async url=>{
  if(url.endsWith('test-3-1h2q'))throw Error('private@example.invalid')
  if(url.endsWith('test-2-nriz'))return listing('replacement-page')
  if(url.endsWith('faculty-recital-series-carl-schultz-ttzqs6'))return detail(url,urls['test-1-4vd3'],{startDate:'2027-01-23T04:30:00Z'})
  return fixture(url)
 }})
 assert.deepEqual(report.results.map(r=>r.status),['section-unavailable-or-invalid','known-page-not-indexed','publisher-claim-changed'])
 assert.deepEqual(report.results[2].differingFields,['start']);assert.doesNotMatch(JSON.stringify(report),/private@example/)
})
test('expired known answers do not perform network requests and do not count as verified',async()=>{
 const report=await probePresentsPublic({approvedRead:true,now:new Date('2027-03-01T00:00:00Z'),fetchImpl:async()=>assert.fail('network')})
 assert.ok(report.results.every(r=>r.status==='historical-known-answer'))
 await assert.rejects(probePresentsPublic({now,fetchImpl:async()=>assert.fail('network')}),/approval/)
})
