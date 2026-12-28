import test from 'node:test'
import assert from 'node:assert/strict'
import { indexTicketCatalog, ticketCatalogEvidence } from './ticketCatalogEvidence.mjs'
const url = 'https://scupresents.scu.edu/event/fixture-show'
const event = { id:'da2f880c-2a83-8d1a-8c05-123456abcdef', hostName:'SCU Presents', description:'Tickets from box office.\nCalendar: ' + url, location:'Louis B. Mayer Theatre' }
const matches = (rows=[event],source='scu-presents-dance',link=url) => ticketCatalogEvidence(indexTicketCatalog(rows),source,link)
test('exact ticket link retrieves existing live card despite a normalized venue name',()=>{
  assert.deepEqual(matches(),[event]); assert.deepEqual(matches([event],'scu-presents-theatre-music'),[event])
})
test('other showtimes and other source types do not borrow the card identity',()=>{
  assert.deepEqual(matches([event],'scu-presents-dance',url+'-second'),[])
  assert.deepEqual(matches([event],'scu-engineering-newsletter'),[])
})
test('manual, official and other host listings cannot claim the live source link',()=>{
  for(const change of [{id:'manual-id'},{id:'da2f880c-2a83-8d1a-8c04-123456abcdef'},{hostName:'Other host'},{description:null}]) assert.deepEqual(matches([{...event,...change}]),[])
})
test('reject private parameters, embedded prose, multiple markers and malformed links',()=>{
  for(const description of [url,'See '+url,'\nCalendar: '+url+'?token=secret','\nCalendar: '+url+'#fragment','\nCalendar: '+url+'\nSee you','\nCalendar: '+url+'\nCalendar: '+url,'\nCalendar: https://example.invalid/event/fixture-show']) assert.deepEqual(matches([{...event,description}]),[])
})
test('duplicate live references retain both candidates for ambiguity review',()=>{
  const other={...event,id:'da2f880c-2a83-8d1a-8c05-abcdef123456'}
  assert.deepEqual(matches([event,other]),[event,other])
})
