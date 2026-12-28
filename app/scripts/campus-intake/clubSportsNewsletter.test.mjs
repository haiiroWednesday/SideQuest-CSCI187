import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clubSportsNewsletter} from './clubSportsNewsletter.mjs'
const issueUrl='https://www.scu.edu/email/recreation/club-sports---emails/october-club-sports-news/'
const opt={issueUrl,published:'2026-10-01',now:new Date('2026-10-02T08:00:00Z')}
const card=(day,title,info)=>'<table class="cal-table"><tr><td><div class="cal-date-month">Oct</div><div class="cal-date-day">'+day+'</div></td><td class="cal-event-block"><div class="cal-event-title">'+title+'</div><div class="cal-event-summary">'+info+'</div></td></tr></table>'
test('real observed newsletter layout preserves time and venue, never invents end or identity',()=>{
 const r=clubSportsNewsletter(card(10,"Men's Lacrosse Alumni Game",'10 a.m. at Bellomy Field'),opt).records[0]
 assert.equal(r.date,'2026-10-10');assert.equal(r.start,'10:00');assert.equal(r.end,null);assert.equal(r.location,'Bellomy Field')
 assert.equal(r.reviewState,'held');assert.ok(r.reasons.includes('end-unavailable'));assert.equal(r.occurrenceId,undefined)
})
test('noon, all-day, away venues and cancellation remain distinct',()=>{
 const r=clubSportsNewsletter(card(10,'Soccer','Noon at Stanton')+card(31,'Tournament','All Day at Bellomy Field')+card(31,'Cancelled game','1 p.m. at Berkeley'),opt).records
 assert.equal(r[0].start,'12:00');assert.equal(r[1].start,null);assert.equal(r[1].location,'Bellomy Field');assert.equal(r[2].location,null);assert.ok(r[2].reasons.includes('canceled'))
})
test('historical evidence stays held and arbitrary issue origins refused',()=>{
 const r=clubSportsNewsletter(card(10,'Soccer','Noon at Stanton'),{...opt,now:new Date('2026-12-08T08:00:00Z')}).records[0]
 assert.ok(r.reasons.includes('already-started'))
 assert.throws(()=>clubSportsNewsletter('',{...opt,issueUrl:'https://evil.example/'}))
})

test('ignores an end-only clock and recognizes a start already reached today', () => {
  const html = card(2, 'Workshop', 'TBD, ends at 5 p.m. at Bellomy Field') +
    card(2, 'Game', '10 a.m. at Bellomy Field')
  const [workshop, game] = clubSportsNewsletter(html, { ...opt, now: new Date('2026-10-02T17:00Z') }).records
  assert.equal(workshop.start, null)
  assert.ok(game.reasons.includes('already-started'))
})
