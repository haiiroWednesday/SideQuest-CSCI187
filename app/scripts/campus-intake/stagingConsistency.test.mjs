import test from 'node:test'
import assert from 'node:assert/strict'
import { combineAvailability, inspectMissingDetails } from './stagingConsistency.mjs'
const healthy = { unavailable: [], unrecognized: 0, healthy: true }
const partial = { unavailable: ['SCU Presents'], unrecognized: 0, healthy: false }
const id = 'da2f880c-2a83-8d1a-8c05-88336cb37ec6'
const row = { page:'https://scupresents.scu.edu/event/fixture', expectedId:id, checks:[], status:'homepage-observed' }
const report = (...results) => ({status:'homepage-received',results})
const validate = rows => { if (rows.length!==1 || typeof rows[0]?.id!=='string' || !rows[0].title) throw Error('invalid') }
const expected = status => [{page:row.page,id,status}]
test('matching healthy samples permit a bounded healthy observation',()=>{
 assert.deepEqual(combineAvailability(healthy,healthy),{stable:true,availability:healthy})
 assert.deepEqual(combineAvailability(partial,partial),{stable:true,availability:partial})
 assert.equal(combineAvailability(null,healthy),null)
})
test('cold-start transition cannot label a catalog complete',()=>{
 for(const [a,b] of [[healthy,partial],[partial,healthy]]) assert.deepEqual(combineAvailability(a,b),{stable:false,availability:partial})
 const unknown={unavailable:[],unrecognized:1,healthy:false}
 assert.equal(combineAvailability(unknown,unknown).stable,false)
 assert.deepEqual(combineAvailability(partial,{unavailable:['SCU ACM'],unrecognized:0,healthy:false}).availability.unavailable,['SCU ACM','SCU Presents'])
})
test('direct lookup distinguishes a returned missing-list event from null',async()=>{
 const calls=[]
 assert.deepEqual(await inspectMissingDetails(report(row),[],async(path,limit)=>{calls.push(path);assert.equal(limit,64000);return {id,title:'Fixture',description:'private@example.invalid'}},validate),expected('detail-returned'))
 assert.deepEqual(calls,['/api/events?id='+id])
 assert.deepEqual(await inspectMissingDetails(report(row),[],async()=>null,validate),expected('detail-not-found'))
})
test('failed requests and malformed or wrong detail IDs do not become missing events',async()=>{
 for(const status of [503,504,404,429]) {
   const result=await inspectMissingDetails(report(row),[],async()=>{throw Object.assign(Error('private@example.invalid'),{status})},validate)
   assert.deepEqual(result,expected(status===503||status===504?'details-unavailable':'detail-read-failed'))
 }
 for(const value of [{id,title:''},{id:'other',title:'Fixture'},[],{id:null,title:'Fixture'}]) assert.deepEqual(await inspectMissingDetails(report(row),[],async()=>value,validate),expected('invalid-detail-response'))
})
test('only missing, in-window, verified homepage identities are requested',async()=>{
 const noRead=async()=>assert.fail('network')
 assert.deepEqual(await inspectMissingDetails(report(row),[{id:id.toUpperCase()}],noRead,validate),[])
 for(const change of [{checks:['beyond-runtime-window']},{status:'homepage-ambiguous'},{page:row.page+'?token=private'},{expectedId:'12345678-1234-4234-8234-123456789012'}]) assert.deepEqual(await inspectMissingDetails(report({...row,...change}),[],noRead,validate),[])
 assert.deepEqual(await inspectMissingDetails({status:'homepage-unavailable'},[],noRead,validate),[])
 const many=Array.from({length:7},(_,i)=>({...row,expectedId:'da2f880c-2a83-8d1a-8c05-'+String(i).padStart(12,'0')}))
 let calls=0;const results=await inspectMissingDetails(report(row,row,...many),[],async()=>{calls++;return null},validate)
 assert.equal(calls,3);assert.equal(results.length,3)
})
