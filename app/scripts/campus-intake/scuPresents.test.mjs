import test from 'node:test'
import assert from 'node:assert/strict'
import { collectScuPresents } from './scuPresents.mjs'
const now = new Date('2026-12-15T12:00:00Z')
const origin = 'https://scupresents.scu.edu'
const season = 'scu-presents-theatre-music'
const response = body => new Response(body, { headers: { 'content-type': 'text/html' } })
const listing = (...ids) => ids.map(id => '<a class="other-event-box-link" href="/event/' + id + '">Show</a>').join('')
function detail(url, fields = {}) {
  return response('<script type="application/ld+json">' + JSON.stringify({ '@type':'Event', url, name:'Fixture show',
    location:{name:'Music Recital Hall'}, startDate:'2027-02-26T03:30:00Z', endDate:'2027-02-26T05:30:00Z',
    eventStatus:'https://schema.org/EventScheduled', eventAttendanceMode:'https://schema.org/OfflineEventAttendanceMode', ...fields }) + '</script>')
}
test('season uses only the two registered public sections and deduplicates page links', async () => {
  const calls=[]
  const result = await collectScuPresents({ approvedRead:true, now, source:season, fetchImpl:async (url, request) => {
    calls.push(url); assert.equal(request.redirect,'error')
    if (url.endsWith('test-2-nriz')) return response(listing('early','late'))
    if (url.endsWith('test-1-4vd3')) return response(listing('early','music'))
    return detail(url, {startDate:url.endsWith('late')?'2027-02-27T03:30:00Z':'2027-02-26T03:30:00Z'})
  }})
  assert.deepEqual(calls.slice(0,2),[origin+'/section/test-2-nriz',origin+'/section/test-1-4vd3'])
  assert.equal(calls.length,5); assert.equal(result.pages,3); assert.equal(result.sectionsRead,2)
  assert.equal(result.complete,true); assert.equal(result.records.length,3)
  assert.ok(result.records.every(row=>row.source===season && row.end===null && row.reviewState==='held' && row.reasons.includes('outside-runtime-window')))
  assert.equal(result.records[0].evidence.endDate,'2027-02-26T05:30:00.000Z')
  assert.notEqual(result.records[0].sourceUrl,result.records[1].sourceUrl)
})
test('default dance source retains its own index and distinct showtimes', async () => {
  const calls=[]
  const result=await collectScuPresents({approvedRead:true,now,fetchImpl:async url=>{
    calls.push(url)
    return url.includes('/section/')?response(listing('early','late')):detail(url)
  }})
  assert.equal(calls[0],origin+'/section/test-3-1h2q')
  assert.equal(result.provider,'scu-presents-dance'); assert.equal(result.records.length,2)
})
test('partial section and page failures retain other evidence with no private error payloads', async () => {
  const result=await collectScuPresents({approvedRead:true,now,source:season,fetchImpl:async url=>{
    if (url.endsWith('test-2-nriz')) throw Error('private@example.invalid')
    if (url.endsWith('test-1-4vd3')) return response(listing('good','bad'))
    if (url.endsWith('bad')) return response('<script type="application/ld+json">private@example.invalid</script>')
    return detail(url)
  }})
  assert.equal(result.complete,false);assert.equal(result.sectionsRead,1);assert.equal(result.failures.length,2);assert.equal(result.records.length,1)
  assert.doesNotMatch(JSON.stringify(result),/private@example/)
})
test('missing and malformed starts, past and beyond-window rows, and cancellation are accounted for', async () => {
  const fields={ tba:{startDate:'2027-01-01'}, impossible:{startDate:'2027-02-29T03:00:00Z'}, past:{startDate:'2026-12-14T03:00:00Z'},
    far:{startDate:'2027-05-01T03:00:00Z'}, canceled:{eventStatus:'https://schema.org/EventCancelled'}, online:{eventAttendanceMode:'https://schema.org/OnlineEventAttendanceMode'}, good:{} }
  const result=await collectScuPresents({approvedRead:true,now,fetchImpl:async url=>url.includes('/section/')?response(listing(...Object.keys(fields))):detail(url,fields[url.split('/').pop()])})
  assert.deepEqual(result.omitted,{missingStart:2,outsideWindow:2,other:2})
  assert.equal(result.records.length,1);assert.equal(result.pages,7);assert.equal(result.excludedMissingStart,2)
})
test('unknown sources, missing approval, unsafe links and oversized sections fail closed', async () => {
  const noFetch=async()=>assert.fail('unexpected fetch')
  await assert.rejects(collectScuPresents({fetchImpl:noFetch}),/approval/)
  await assert.rejects(collectScuPresents({approvedRead:true,source:'unknown',fetchImpl:noFetch}),/Unknown/)
  for(const html of ['<a class="other-event-box-link" href="https://example.invalid/event/x">Bad</a>',listing(...Array.from({length:41},(_,i)=>'fixture-'+i))]) {
    let calls=0
    await assert.rejects(collectScuPresents({approvedRead:true,now,fetchImpl:async()=>{calls++;return response(html)}}),/No supported/)
    assert.equal(calls,1)
  }
})
test('box-office metadata uses the same ampersands as the public listing', async () => {
  const result = await collectScuPresents({ approvedRead: true, now, source: season, fetchImpl: async url =>
    url.includes('/section/') ? response(listing('concert')) :
      detail(url, { name: 'Orchestra &amp; Wind Ensemble', location: { name: 'Arts & Music Hall' } }) })
  const [record] = result.records
  assert.equal(record.title, 'Orchestra & Wind Ensemble')
  assert.equal(record.location, 'Arts & Music Hall')
  assert.equal(record.sourceUrl, origin + '/event/concert')
  assert.equal(record.end, null)
  assert.equal(record.reviewState, 'held')
})

test('private-looking fields and invalid end timestamps are not copied', async () => {
  const result=await collectScuPresents({approvedRead:true,now,fetchImpl:async url=>url.includes('/section/')?response(listing('private-fields')):
    detail(url,{name:'Contact private@example.invalid',location:{name:'https://example.invalid/private'},endDate:'token=private'})})
  const [row]=result.records
  assert.equal(row.title,null);assert.equal(row.location,null);assert.equal(row.end,null);assert.equal(row.evidence.endDate,null)
  assert.ok(row.reasons.includes('title-unavailable')&&row.reasons.includes('location-unavailable'))
  assert.doesNotMatch(JSON.stringify(result),/private@example|token=/)
})
