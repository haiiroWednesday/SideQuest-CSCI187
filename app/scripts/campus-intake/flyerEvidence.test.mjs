import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collectFlyerEvidence} from './flyerEvidence.mjs'
const base={authorized:true,postUrl:'https://www.instagram.com/p/Fixture1/',postedOn:'2026-12-07',imageRef:'poster.png'}
test('flyer supplies missing caption facts with exact field passages but no automatic approval',()=>{
 const result=collectFlyerEvidence({...base,caption:'Join our workshop!',transcript:'Date: January 8, 2027\nTime: 1–3 p.m.\nVenue: Heafey 243'})
 assert.equal(result.fields.start.values[0].value,'13:00')
 assert.equal(result.fields.end.values[0].value,'15:00')
 assert.equal(result.fields.date.values[0].value,'2027-01-08')
 assert.equal(result.fields.location.values[0].passage,'Venue: Heafey 243')
 assert.equal(result.fields.start.values[0].imageRef,'poster.png')
 assert.equal(result.reviewState,'held')
})
test('caption disagreement with flyer is preserved, not resolved by guessing',()=>{
 const result=collectFlyerEvidence({...base,caption:'Date: Dec 9\nTime: 5 p.m.',transcript:'Date: December 10\nTime: 6–7 p.m.'})
 assert.equal(result.fields.date.state,'disputed')
 assert.equal(result.fields.start.state,'disputed')
 assert.ok(result.reasons.includes('field-conflict'))
})
test('door times, private links, floating dates and invalid intervals stay held',()=>{
 const result=collectFlyerEvidence({...base,transcript:'Date: Tomorrow\nTime: doors open 6 p.m.\nVenue: https://zoom.us/private'})
 assert.equal(result.fields.start.state,'missing')
 assert.equal(result.fields.date.state,'missing')
 assert.equal(result.fields.location.state,'missing')
 assert.ok(result.reasons.includes('start-unavailable'))
 const reversed=collectFlyerEvidence({...base,transcript:'Start: 6 p.m.\nEnd: 5 p.m.'})
 assert.ok(reversed.reasons.includes('invalid-interval'))
 assert.throws(()=>collectFlyerEvidence({...base,authorized:false}),/Approved/)
})
test('an explicit year is preserved, and impossible dates are not rolled over',()=>{
 assert.equal(collectFlyerEvidence({...base,transcript:'Date: Feb 29, 2027'}).fields.date.state,'missing')
 assert.equal(collectFlyerEvidence({...base,transcript:'Date: December 9, 2025'}).fields.date.values[0].value,'2025-12-09')
})
