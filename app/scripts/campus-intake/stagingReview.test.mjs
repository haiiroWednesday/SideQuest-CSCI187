import test from 'node:test'
import assert from 'node:assert/strict'
import {probeStaging} from './stagingReview.mjs'
const now=new Date('2026-12-15T18:00:00Z')
const page='https://scupresents.scu.edu/event/fixture'
const report={results:[{status:'verified',category:'music',page,date:'2027-01-22',start:'19:30',title:'Fixture',location:'Music Recital Hall'}]}
const event={id:'da2f880c-2a83-8d1a-8c05-123456abcdef',hostName:'SCU Presents',description:'Tickets.\nCalendar: '+page,date:'2027-01-22',start:'19:30',end:'21:30',title:'Fixture',location:'Music Recital Hall',endAssumed:true}
const other={...event,id:'12345678-1234-4234-8234-123456789012',hostName:'Private student',description:'private@example.invalid'}
const response=value=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}})
const run=async({rows=[event,other],health={unavailable:[]},versions=['abcdef123','abcdef123'],ticketReport=report,fail=false}={})=>{
 const calls=[];let v=0
 const out=await probeStaging({approvedRead:true,now,ticketReport,fetchImpl:async(url,request)=>{
  assert.match(url,/^https:\/\/sidequest-csci187-rc121-staging\.onrender\.com\/api\//);assert.equal(request.method,'GET');assert.equal(request.redirect,'error');calls.push(url)
  if(fail)throw Error('private@example.invalid')
  return response(url.endsWith('/version')?{commit:versions[v++]}:url.endsWith('/availability')?health:rows)
 }})
 return {out,calls}
}
test('reads four public endpoints, reports counts and preserves only live ticket IDs',async()=>{
 const {out,calls}=await run();assert.equal(calls.length,4);assert.deepEqual(out.counts,{total:2,official:0,independent:1,other:1});assert.equal(out.status,'catalog-received');assert.equal(out.ticketChecks[0].status,'present');assert.equal(out.ticketChecks[0].matches[0].id,event.id);assert.equal(out.ticketChecks[0].matches[0].endAssumed,true);assert.equal(out.published,0);assert.doesNotMatch(JSON.stringify(out),/Private student|private@example/)
})
test('partial catalog, changed release and invalid rows cannot establish coverage',async()=>{
 assert.equal((await run({health:{unavailable:['private@example.invalid']}})).out.status,'catalog-partial')
 assert.equal((await run({health:{unavailable:[null]}})).out.status,'catalog-availability-unverified')
 assert.equal((await run({versions:['abcdef123','abcdef124']})).out.status,'release-unverified')
 for(const rows of [[],[event,event],[{...event,start:'25:00'}],[{...event,date:'2027-02-29'}]])assert.equal((await run({rows})).out.status,'catalog-invalid')
 const failed=(await run({fail:true})).out;assert.equal(failed.status,'staging-unavailable');assert.doesNotMatch(JSON.stringify(failed),/private@example/)
})
test('missing showtime is not observed, distant showtime is outside horizon and changed fields remain held',async()=>{
 assert.equal((await run({rows:[other]})).out.ticketChecks[0].status,'not-observed')
 const distant={results:[{...report.results[0],date:'2027-03-01'}]};assert.equal((await run({rows:[other],ticketReport:distant})).out.ticketChecks[0].status,'beyond-runtime-window')
 const moved=(await run({rows:[{...event,location:'Different hall'}]})).out.ticketChecks[0];assert.equal(moved.status,'detail-review');assert.deepEqual(moved.matches[0].differingFields,['location'])
 const ambiguous=(await run({rows:[event,{...event,id:'da2f880c-2a83-8d1a-8c05-abcdef123456'}]})).out;assert.equal(ambiguous.ticketChecks[0].status,'ambiguous')
})
test('no network without explicit approval and unverified page evidence is ignored',async()=>{
 await assert.rejects(probeStaging({fetchImpl:async()=>assert.fail('network')}),/approval/)
 const {out}=await run({ticketReport:{results:[{...report.results[0],status:'publisher-claim-changed'},{...report.results[0],page:page+'?token=secret'}]}});assert.deepEqual(out.ticketChecks,[])
})


test('partial availability exposes only registered public labels and positive observed matches',async()=>{
 const health={unavailable:['SCU official calendar (beyond 45 days)','SCU ACM','private@example.invalid','SCU ACM']}
 const {out}=await run({health});assert.equal(out.status,'catalog-partial');assert.equal(out.counts,undefined)
 assert.deepEqual(out.observedCounts,{total:2,official:0,independent:1,other:1})
 assert.deepEqual(out.availability,{unavailable:['SCU ACM','SCU official calendar (beyond 45 days)'],unrecognized:1,healthy:false})
 assert.equal(out.ticketChecks[0].status,'present');assert.doesNotMatch(JSON.stringify(out),/private@example/)
 assert.equal((await run({health,rows:[other]})).out.ticketChecks[0].status,'catalog-incomplete')
})
