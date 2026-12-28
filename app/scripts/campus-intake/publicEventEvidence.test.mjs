import {test} from 'node:test'
import assert from 'node:assert/strict'
import {eventPageEvidence} from './publicEventEvidence.mjs'
const source={id:'luma-review',page:'https://luma.com/fixture-workshop'}
const now=new Date('2026-12-08T08:00:00Z')
const event={'@context':'https://schema.org','@type':'Event',name:'Workshop',url:source.page,
 startDate:'2026-12-09T18:00:00-08:00',endDate:'2026-12-09T19:00:00-08:00',
 eventStatus:'https://schema.org/EventScheduled',location:{'@type':'Place',name:'Heafey 243'},
 organizer:{'@type':'Organization',name:'Fixture Club'}}
const html=o=>'<script type="application/ld+json">'+JSON.stringify(o)+'</script>'
const read=(o,s=source)=>eventPageEvidence(html(o),s,{approvedRead:true,now})
test('verified public page metadata becomes a held candidate, not a public event',()=>{
 const r=read(event).records[0]
 assert.equal(r.providerId,'fixture-workshop');assert.equal(r.start,'18:00');assert.equal(r.end,'19:00')
 assert.equal(r.reviewState,'held');assert.ok(r.reasons.includes('eligibility-review'))
 assert.equal(r.location,'Heafey 243');assert.equal(r.listedCalendar,'Fixture Club')
})
test('related events cannot inherit the page identity; matching graph event survives',()=>{
 const other={...event,url:'https://luma.com/another-event'}
 assert.equal(read(other).records.length,0)
 assert.equal(read({'@graph':[event,other]}).records.length,1)
})
test('floating dates, missing status and private person attribution stay unknown',()=>{
 const r=read({...event,startDate:'2026-12-09T18:00:00',eventStatus:undefined,organizer:{'@type':'Person',name:'Private Person'}}).records[0]
 assert.equal(r.start,null);assert.equal(r.listedCalendar,null)
 assert.ok(r.reasons.includes('status-review'));assert.ok(!JSON.stringify(r).includes('Private Person'))
})
test('explicit cancellation and virtual events cannot become automatically attendable',()=>{
 const r=read({...event,eventStatus:'https://schema.org/EventCancelled',eventAttendanceMode:'https://schema.org/OnlineEventAttendanceMode'}).records[0]
 assert.ok(r.reasons.includes('canceled'));assert.equal(r.location,null)
})
test('no private URL, arbitrary origin or Devpost submission deadline promoted',()=>{
 for(const page of ['https://luma.com/fixture-workshop?token=x','https://example.org/event','https://hack-for-humanity-2026.devpost.com/'])assert.throws(()=>read(event,{...source,page}),/Unsupported/)
 assert.throws(()=>eventPageEvidence(html(event),source),/approval/)
})
test('multiple unattributed events stay unresolved, no invented identity',()=>{
 const a={...event,url:undefined},b={...a,name:'Other'}
 assert.equal(read([a,b]).records.length,0)
})

test('an explicit replacement notice overrides scheduled metadata without following links or merging identities', async () => {
  const { compareAnnouncements } = await import('./announcementComparison.mjs')
  const moved = read({ ...event, name: 'Using a new Luma page, not this one',
    description: 'https://luma.com/new?secret=ignored',
    location: { name: 'Bergin 116', address: 'Bergin 116' } }).records[0]
  const page = 'https://luma.com/new'
  const current = read({ ...event, url: page, location: { name: 'Heafey-Bergin',
    address: { streetAddress: 'Heafey-Bergin', addressLocality: 'Santa Clara' } } }, { ...source, page }).records[0]
  assert.equal(moved.location, 'Bergin 116')
  assert.equal(current.location, 'Heafey-Bergin, Santa Clara')
  assert.notEqual(moved.occurrenceKey, current.occurrenceKey)
  const report = compareAnnouncements([moved, current], [], now)
  assert.equal(report.counts['correction-review'], 1)
  assert.equal(report.counts.unmatched, 1)
  assert.equal(report.published, 0)
  assert.doesNotMatch(JSON.stringify(report), /secret|ignored/)
  assert.throws(() => read(event, { ...source, page: 'https://luma.com:9000/new' }), /Unsupported/)
})
