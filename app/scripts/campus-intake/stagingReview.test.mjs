import test from 'node:test'
import assert from 'node:assert/strict'
import {probeStaging} from './stagingReview.mjs'
const now=new Date('2026-12-15T18:00:00Z')
const page='https://scupresents.scu.edu/event/fixture'
const report={results:[{status:'verified',category:'music',page,date:'2027-01-22',start:'19:30',title:'Fixture',location:'Music Recital Hall'}]}
const event={id:'da2f880c-2a83-8d1a-8c05-123456abcdef',hostName:'SCU Presents',description:'Tickets.\nCalendar: '+page,date:'2027-01-22',start:'19:30',end:'21:30',title:'Fixture',location:'Music Recital Hall',endAssumed:true}
const other={...event,id:'12345678-1234-4234-8234-123456789012',hostName:'Private student',description:'private@example.invalid'}
const response=value=>new Response(JSON.stringify(value),{headers:{'content-type':'application/json'}})
const run=async({rows=[event,other],health={unavailable:[]},versions=['abcdef123','abcdef123'],ticketReport=report,fail=false,healthAfter=health,homeReport,detail=null,recoveredRows=rows,recoveryHealth=healthAfter}={})=>{
 const calls=[];let v=0,h=0,r=0
 const out=await probeStaging({approvedRead:true,now,ticketReport,homeReport,fetchImpl:async(url,request)=>{
  assert.match(url,/^https:\/\/sidequest-csci187-rc121-staging\.onrender\.com\/api\//);assert.equal(request.method,'GET');assert.equal(request.redirect,'error');calls.push(url)
  if(fail)throw Error('private@example.invalid')
  if(url.includes('/api/events?id='))return response(detail)
  return response(url.endsWith('/version')?{commit:versions[v++]}:url.endsWith('/availability')?([health,healthAfter,recoveryHealth][h++]):(r++===0?rows:recoveredRows))
 }})
 return {out,calls}
}
test('brackets the catalog with availability samples, reports counts and preserves only live ticket IDs',async()=>{
 const {out,calls}=await run();assert.equal(calls.length,5);assert.deepEqual(out.counts,{total:2,official:0,independent:1,other:1});assert.equal(out.status,'catalog-received');assert.equal(out.ticketChecks[0].status,'present');assert.equal(out.ticketChecks[0].matches[0].id,event.id);assert.equal(out.ticketChecks[0].matches[0].endAssumed,true);assert.equal(out.published,0);assert.doesNotMatch(JSON.stringify(out),/Private student|private@example/)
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
 const {out}=await run({health});assert.equal(out.status,'catalog-partial');assert.equal(out.availabilityStable,false);assert.equal(out.counts,undefined)
 assert.deepEqual(out.observedCounts,{total:2,official:0,independent:1,other:1})
 assert.deepEqual(out.availability,{unavailable:['SCU ACM','SCU official calendar (beyond 45 days)'],unrecognized:1,healthy:false})
 assert.equal(out.ticketChecks[0].status,'present');assert.doesNotMatch(JSON.stringify(out),/private@example/)
 assert.equal((await run({health,rows:[other]})).out.ticketChecks[0].status,'catalog-incomplete')
})


test('availability recovery during the read cannot establish a missing event',async()=>{
 const {out,calls}=await run({rows:[other],health:{unavailable:['SCU Presents']},healthAfter:{unavailable:[]}})
 assert.deepEqual(calls.map(url=>new URL(url).pathname),['/api/version','/api/catalog/availability','/api/events','/api/catalog/availability','/api/version'])
 assert.equal(out.status,'catalog-health-changed');assert.equal(out.availabilityStable,false)
 assert.equal(out.counts,undefined);assert.equal(out.ticketChecks[0].status,'catalog-incomplete')
})
test('direct lookup records an existing event independently of the observed Discover list',async()=>{
 const homeReport={status:'homepage-received',results:[{page,status:'homepage-observed',checks:[],expectedId:event.id}]}
 const {out,calls}=await run({rows:[other],homeReport,detail:event})
 assert.equal(calls.length,8);assert.equal(out.homeChecks[0].expectedIdObserved,false)
 assert.deepEqual(out.directChecks,[{page,id:event.id,status:'detail-returned'}])
 assert.equal(out.ticketChecks[0].status,'not-observed')
})


test('one follow-up read shows a missing listing reappearing during source recovery',async()=>{
 const homeReport={status:'homepage-received',results:[{page,status:'homepage-observed',checks:[],expectedId:event.id}]}
 const {out,calls}=await run({rows:[other],homeReport,detail:event,recoveredRows:[event,other],health:{unavailable:['SCU Presents']},healthAfter:{unavailable:[]}})
 assert.equal(calls.length,8);assert.equal(out.status,'catalog-health-changed');assert.equal(out.homeChecks[0].expectedIdObserved,false)
 assert.deepEqual(out.recoveryRead,{status:'catalog-reread',observedTotal:2,availability:{unavailable:[],unrecognized:0,healthy:true},availabilityStable:true,details:[{page,id:event.id,observed:true}]})
})
test('a persistent omission remains evidence for review, and a malformed reread does not erase the first observation',async()=>{
 const homeReport={status:'homepage-received',results:[{page,status:'homepage-observed',checks:[],expectedId:event.id}]}
 const options={rows:[other],homeReport,detail:event}
 const persistent=(await run(options)).out
 assert.equal(persistent.recoveryRead.details[0].observed,false)
 assert.equal(persistent.ticketChecks[0].status,'not-observed')
 const invalid=(await run({...options,recoveredRows:[]})).out
 assert.equal(invalid.recoveryRead.status,'catalog-reread-unavailable')
 assert.equal(invalid.directChecks[0].status,'detail-returned')
 const changed=(await run({...options,versions:['abcdef123','abcdef124']})).out
 assert.equal(changed.status,'release-unverified');assert.equal(changed.recoveryRead,undefined)
})


test('persistent omission reports only bounded official same-slot candidates, never private rows',async()=>{
 const homeReport={status:'homepage-received',results:[{page,status:'homepage-observed',checks:[],expectedId:event.id}]}
 const official={...event,id:'da2f880c-2a83-8d1a-8c04-00000000007b',description:'Official.\nSource: https://events.scu.edu/event/123-fixture',hostName:'Music',title:'Fixture recital'}
 const {out}=await run({rows:[other,official],homeReport,detail:event})
 assert.deepEqual(out.recoveryRead.details[0].officialSlotEvidence,{count:1,candidates:[{id:official.id,providerId:123,sourceUrl:'https://events.scu.edu/event/123-fixture',title:'Fixture recital',location:event.location,titleMatches:false,venueTextMatches:true}]})
 assert.equal(out.recoveryRead.details[0].observed,false);assert.doesNotMatch(JSON.stringify(out),/private@example|Private student/)
})


test('the Mayer box-office name still requires the exact show title and correct official ID', async () => {
  const ticketReport = { results: [{ ...report.results[0], location: 'Louis B. Mayer' }] }
  const official = { ...event, id: 'da2f880c-2a83-8d1a-8c04-00000000007b', location: 'Louis B. Mayer Theatre',
    description: 'Show.\nSource: https://events.scu.edu/event/123-fixture' }
  const check = async change => (await run({ ticketReport, rows: [{ ...official, ...change }] })).out.ticketChecks[0]
  assert.equal((await check({})).status, 'official-slot-match')
  for (const change of [{ title: 'Arts Series - Fixture' }, { location: 'Louis B. Mayer Theatre Lobby' },
    { description: 'Show.\nSource: https://events.scu.edu/event/124-fixture' }]) {
    assert.equal((await check(change)).status, 'not-observed')
  }
})

test('corroborated official counterpart counts as observed coverage without claiming a shared ID',async()=>{
 const official={...event,id:'da2f880c-2a83-8d1a-8c04-00000000007b',description:'Official.\nSource: https://events.scu.edu/event/123-fixture',hostName:'Music'}
 const homeReport={status:'homepage-received',results:[{page,status:'homepage-observed',checks:[],expectedId:event.id}]}
 const options={rows:[official],homeReport,detail:event}
 const {out}=await run(options)
 assert.equal(out.ticketChecks[0].status,'official-slot-match')
 assert.deepEqual(out.ticketChecks[0].officialMatches,[{id:official.id,providerId:123,sourceUrl:'https://events.scu.edu/event/123-fixture'}])
 assert.deepEqual(out.ticketChecks[0].matches,[]);assert.equal(out.homeChecks[0].expectedIdObserved,false)
 assert.equal(out.directChecks[0].status,'detail-returned');assert.equal(out.published,0)
 assert.equal((await run({...options,health:{unavailable:['SCU ACM']}})).out.ticketChecks[0].status,'official-slot-match')
 for(const changes of [{title:'Other recital'},{location:'Different room'},{description:'Official.\nSource: https://events.scu.edu/event/124-fixture'}]){
  const result=(await run({...options,rows:[{...official,...changes}]})).out
  assert.equal(result.ticketChecks[0].status,'not-observed');assert.equal(result.ticketChecks[0].officialMatches,undefined)
 }
 const another={...official,id:'da2f880c-2a83-8d1a-8c04-00000000007c',description:'Official.\nSource: https://events.scu.edu/event/124-fixture'}
 assert.equal((await run({...options,rows:[official,another]})).out.ticketChecks[0].status,'ambiguous')
})
