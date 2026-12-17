import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicLinks, publicArchive, lumaCalendarId, lumaCityId, campusIcsLeads, newsletterIssueLinks, publicEventLinks, googleGroupFeed, publicCalendarAudit } from './discover-organizer-routes.mjs'
test('only public publishing links and safe registration form routes',()=>{
  assert.deepEqual(publicLinks('<a href="/cultural-clubs/vsa">VSA</a><a href="https://linktr.ee/scuvsa?utm_source=abc">Club</a><a href="https://docs.google.com/forms/d/x/edit">Private</a><a href="https://evil.example/">No</a>', 'https://www.mccscu.com/'),['https://linktr.ee/scuvsa','https://www.mccscu.com/cultural-clubs/vsa'])
})
test('newsletter archive is a public platform route, not a subscription or API key',()=>{
  assert.equal(publicArchive('https://gmail.us20.list-manage.com/subscribe?u=6857dba4fb10cb90649f7199e&id=aefe098bcf'),'https://gmail.us20.campaign-archive.com/home/?u=6857dba4fb10cb90649f7199e&id=aefe098bcf')
  assert.equal(publicArchive('https://evil.example/subscribe?u=x&id=y'),null)
})
test('calendar ID must be attached to the intended public slug',()=>{
  const html='<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{calendar:{slug:'scugmc',api_id:'cal-example'},other:{slug:'another',api_id:'cal-other'}}})+'</script>'
  assert.equal(lumaCalendarId(html,'scugmc'),'cal-example')
  assert.equal(lumaCalendarId(html,'missing'),null)
})

test('city identifiers must belong to the requested public discovery route',()=>{
  const html='<script id="__NEXT_DATA__">'+JSON.stringify({props:{place:{slug:'sf',api_id:'discplace-sf-example'},other:{slug:'nyc',api_id:'discplace-nyc-example'}}})+'</script>'
  assert.equal(lumaCityId(html,'sf'),'discplace-sf-example')
  assert.equal(lumaCityId(html,'san-jose'),null)
})
test('regional feeds produce only campus-location leads, not private events or sponsor mentions',()=>{
  const ics=['BEGIN:VCALENDAR','BEGIN:VEVENT','LOCATION:Santa Clara University\, Heafey','URL:https://luma.com/campus-event?utm_source=test','END:VEVENT','BEGIN:VEVENT','LOCATION:San Francisco','DESCRIPTION:SCU alumni guest','URL:https://luma.com/offcampus','END:VEVENT','BEGIN:VEVENT','LOCATION:Santa Clara University','CLASS:PRIVATE','URL:https://luma.com/private','END:VEVENT','END:VCALENDAR'].join('\r\n')
  assert.deepEqual(campusIcsLeads(ics),{components:3,campusLeads:['https://luma.com/campus-event']})
  assert.throws(()=>campusIcsLeads('BEGIN:VCALENDAR'),/Incomplete/)
})

test('only publisher-hosted public newsletter copies, no personalized URLs',()=>{
  assert.deepEqual(newsletterIssueLinks('<a href="/email/recreation/news/">A</a><a href="/email/recreation/news/?token=abc">B</a><a href="https://evil.example/email/news/">C</a>','https://www.scu.edu/recreation/'),['https://www.scu.edu/email/recreation/news/'])
})
test('event links from public newsletters preserve actual provider identity and refuse private parameters',()=>{
  const html='<a href="https://events.scu.edu/event/123-example?utm_source=email">A</a><a href="https://luma.com/abc?token=private">B</a><a href="https://hack-for-humanity-2026.devpost.com/">C</a><a href="https://www.eventbrite.com/e/workshop-1234">D</a><a href="https://luma.com/def">E</a>'
  assert.deepEqual(publicEventLinks(html,'https://www.scu.edu/email/'),['https://events.scu.edu/event/123-example','https://hack-for-humanity-2026.devpost.com/','https://luma.com/def','https://www.eventbrite.com/e/workshop-1234'])
})

test('public group feed derives only from explicit single group calendar links',()=>{
  const id='c_12345678901234567890@group.calendar.google.com'
  const publicUrl='https://calendar.google.com/calendar/embed?src='+encodeURIComponent(id)
  assert.equal(googleGroupFeed(publicUrl),'https://calendar.google.com/calendar/ical/'+encodeURIComponent(id)+'/public/basic.ics')
  for(const url of [publicUrl+'&token=private',publicUrl+'&src=other',publicUrl+'#private',publicUrl.replace('calendar.google.com','evil.example'),publicUrl.replace(encodeURIComponent(id),'person%40gmail.com')])assert.equal(googleGroupFeed(url),null)
  assert.deepEqual(publicLinks('<a href="https://luma.com/event?token=secret">private</a>','https://www.scu.edu/'),[])
})
test('calendar audit never logs event text and separates invalid responses',()=>{
 const text=['BEGIN:VCALENDAR','BEGIN:VEVENT','SUMMARY:Example','DTSTART:20261209T170000Z','END:VEVENT','BEGIN:VEVENT','CLASS:PRIVATE','DTSTART:20261209T180000Z','END:VEVENT','END:VCALENDAR'].join('\r\n')
 assert.deepEqual(publicCalendarAudit(text),{validIcs:true,publicOrUnspecifiedComponents:1,explicitUtcStarts:1})
 assert.deepEqual(publicCalendarAudit('<html>Not public</html>'),{validIcs:false})
})
