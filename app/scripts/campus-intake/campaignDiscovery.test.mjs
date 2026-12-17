import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectCampaignArchive, probeCampaignDiscovery } from './campaignDiscovery.mjs'
const now = new Date('2026-12-15T18:00:00Z')
const id = 'scu-vsa-archive'
const item = (slug='fixture',date='Wed, 2 Dec 2026 18:00:00 +0000',html='<h2>Upcoming Events</h2><table class="mcnTextBlock"><tr><td>Date: Dec 2</td></tr><tr><td>Time: 8:30 PM</td></tr></table><p>private@example.invalid</p>') => '<item><link>https://mailchi.mp/012345abcdef/'+slug+'</link><pubDate>'+date+'</pubDate><description><![CDATA['+html+']]></description></item>'
const rss = (items=[item()],title='Santa Clara Vietnamese Student Association Archive Feed') => '<rss version="2.0"><channel><title><![CDATA['+title+']]></title>'+items.join('')+'</channel></rss>'
test('public VSA RSS diagnostic emits only known structural counts and public issue link',()=>{
 const out=inspectCampaignArchive(rss(),id,now)
 assert.equal(out.status,'readable-discovery-only');assert.equal(out.issueCount,1);assert.equal(out.ageDays,13)
 assert.equal(out.latestIssue.published,'2026-12-02T18:00:00.000Z');assert.equal(out.layoutCards,1);assert.equal(out.dateMarkers,1);assert.equal(out.timeMarkers,1);assert.equal(out.sectionCounts['upcoming events'],1)
 assert.doesNotMatch(JSON.stringify(out),/private@example|Dec 2|8:30 PM/)
})
test('unknown archive identity does not expose the title or parse items',()=>{
 assert.deepEqual(inspectCampaignArchive(rss([item()],'private@example.invalid Archive Feed'),id,now),{id,status:'identity-review'})
 assert.throws(()=>inspectCampaignArchive(rss(),'unknown',now),/Invalid/)
})
test('newest issue excludes future publications and does not manufacture an event',()=>{
 const out=inspectCampaignArchive(rss([item('older','Tue, 1 Dec 2026 18:00:00 +0000'),item('future','Wed, 16 Dec 2026 18:00:00 +0000'),item('newest')]),id,now)
 assert.equal(out.futureIssues,1);assert.match(out.latestIssue.url,/newest$/);assert.equal(out.issueCount,3)
 assert.equal(inspectCampaignArchive(rss([item('future','Wed, 16 Dec 2026 18:00:00 +0000')]),id,now).status,'no-current-issue')
})
test('malformed, duplicated, private-token and truncated archives fail closed',()=>{
 for(const xml of [rss([]),rss([item(),item()]),rss().replace('/fixture</link>','/fixture?token=secret</link>'),rss().replace('Wed, 2 Dec 2026 18:00:00 +0000','2026-12-02'),rss().replace('</rss>',''),rss([item('x','Wed, 2 Dec 2026 18:00:00 +0000','')])]) assert.throws(()=>inspectCampaignArchive(xml,id,now),/Invalid/)
})
test('probe never subscribes, follows redirects, or propagates arbitrary errors',async()=>{
 const calls=[]
 const result=await probeCampaignDiscovery({approvedRead:true,now,fetchImpl:async(url,request)=>{
  calls.push(url);assert.equal(request.redirect,'error');assert.match(url,/campaign-archive\.com\/feed\?/)
  if(!url.includes('us20.'))throw Error('private@example.invalid')
  return new Response(rss(),{headers:{'content-type':'application/rss+xml'}})
 }})
 assert.equal(calls.length,4);assert.equal(result.published,0)
 assert.deepEqual(result.results.map(row=>row.status),['readable-discovery-only','archive-unavailable-or-invalid','archive-unavailable-or-invalid','archive-unavailable-or-invalid'])
 assert.doesNotMatch(JSON.stringify(result),/private@example/)
 await assert.rejects(probeCampaignDiscovery({now,fetchImpl:async()=>assert.fail('network')}),/approval/)
})


test('archive diagnostics include body layout counts only from nonfuture issues',()=>{
 const body='<p>Workshop on December 2 at 6:30 PM.</p><img src="private-url" alt="A flyer about the meeting">'
 const out=inspectCampaignArchive(rss([item('past','Wed, 2 Dec 2026 18:00:00 +0000',body),item('future','Wed, 16 Dec 2026 18:00:00 +0000',body)]),id,now)
 assert.equal(out.layout.eventDateAndClockLines,1);assert.equal(out.layout.imageCount,1);assert.equal(out.futureIssues,1)
 assert.doesNotMatch(JSON.stringify(out),/private-url|A flyer|6:30 PM/)
})
