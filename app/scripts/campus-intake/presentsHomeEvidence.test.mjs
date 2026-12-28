import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectPresentsHome, homeCatalogEvidence } from './presentsHomeEvidence.mjs'
const now=new Date('2026-12-15T18:00:00Z')
const ticket={status:'verified',page:'https://scupresents.scu.edu/event/fixture',date:'2027-01-22',start:'19:30'}
const show={_id:'fixture-id',url:'fixture',name:'Fixture recital',locationName:'Music Recital Hall',start:'2027-01-23T03:30:00Z',end:'2027-01-23T05:30:00Z',eventType:'SINGLE',showEndTime:false,contact:'private@example.invalid'}
const html=events=>'<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{sellerPage:{events}}}})+'</script>'
const run=rows=>inspectPresentsHome(html(rows),{results:[ticket]},now)
test('observed home row exposes only expected runtime identity and checks',()=>{
 const report=run([show]);assert.equal(report.showCount,1);const row=report.results[0];assert.equal(row.status,'homepage-observed');assert.deepEqual(row.checks,[]);assert.match(row.expectedId,/^da2f880c-2a83-8d1a-8c05-[a-f0-9]{12}$/);assert.equal(row.explicitEnd,false);assert.doesNotMatch(JSON.stringify(report),/fixture-id|private@example/)
 assert.equal(run([{...show,contact:'other'}]).results[0].expectedId,row.expectedId)
})
test('missing and ambiguous homepage rows do not synthesize identities',()=>{
 assert.deepEqual(run([]).results[0],{page:ticket.page,status:'homepage-not-observed',matches:0})
 assert.equal(run([show,show]).results[0].status,'homepage-ambiguous')
})
test('records known runtime filters without claiming full acceptance',()=>{
 const r=run([{...show,eventType:'GROUP',locationName:'',start:'2027-02-14T03:30:00Z',end:'2027-02-15T09:00:00Z',showEndTime:true}]).results[0]
 assert.deepEqual(r.checks,['invalid-required-fields','non-single-event','ticket-home-start-conflict','beyond-runtime-window','cross-day-end'])
 assert.equal(run([{...show,start:'bad'}]).results[0].expectedId,null)
})
test('invalid payload and unverified tickets are not treated as missing events',()=>{
 for(const source of ['<html>maintenance</html>',html(null),html([null])])assert.throws(()=>inspectPresentsHome(source,{results:[ticket]},now))
 assert.deepEqual(inspectPresentsHome(html([show]),{results:[{...ticket,status:'publisher-claim-changed'}]},now).results,[])
})
test('computed ID is checked against actual catalog rather than claimed as observed',()=>{
 const report=run([show]);const expected=report.results[0].expectedId
 assert.deepEqual(homeCatalogEvidence(report,[{id:expected.toUpperCase()}]),[{page:ticket.page,expectedIdObserved:true}])
 assert.deepEqual(homeCatalogEvidence(report,[]),[{page:ticket.page,expectedIdObserved:false}])
 assert.deepEqual(homeCatalogEvidence(run([]),[]),[{page:ticket.page,expectedIdObserved:null}])
 assert.deepEqual(homeCatalogEvidence({status:'homepage-unavailable'},[]),[])
})
