import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectCampaignLayout} from './campaignLayout.mjs'
test('prose dates and clocks are counted without emitting raw prose or events',()=>{
 const out=inspectCampaignLayout('<p>Our workshop is <b>January 12</b> at 6:30&nbsp;PM in Kenna.</p><p>Deadline: January 13 at 8 PM</p><p>Meeting on Tuesday</p><p>Our social is 1/14 at 7pm.</p><p>private@example.invalid</p>')
 assert.equal(out.monthDateLines,2);assert.equal(out.numericDateLines,1);assert.equal(out.weekdayLines,1);assert.equal(out.explicitClockLines,3);assert.equal(out.dateAndClockLines,3);assert.equal(out.eventDateAndClockLines,2);assert.equal(out.deadlineDateAndClockLines,1)
 assert.doesNotMatch(JSON.stringify(out),/Kenna|private@example|January|6:30/)
})
test('image-only and alt-text signals are counted separately, never interpreted as schedules',()=>{
 const out=inspectCampaignLayout('<img src="private-url" alt="A flyer showing January 12 at 7 PM"><img alt=""><img alt="Image"><p>Welcome!</p>')
 assert.equal(out.imageCount,3);assert.equal(out.descriptiveImageCount,1);assert.equal(out.dateAndClockLines,0)
})
test('hidden scripts and styles do not supply public evidence; invalid dates and times do not count',()=>{
 const out=inspectCampaignLayout('<head><title>January 12 7 PM</title></head><!-- January 12 7 PM --><script>January 12 7 PM</script><style>January 12 7 PM</style><p>January 99 at 7:90 PM</p><p>2/99 at 25:00</p>')
 assert.equal(out.dateAndClockLines,0);assert.equal(out.monthDateLines,0);assert.equal(out.numericDateLines,0);assert.equal(out.explicitClockLines,0)
})
test('inline elements preserve ordinary text dates without joining separate paragraphs',()=>{
 const out=inspectCampaignLayout('<p>Meeting on <strong>Feb.</strong> 3 at <em>7 p.m.</em></p><p>March 4</p><p>8 PM</p>')
 assert.equal(out.monthDateLines,2);assert.equal(out.explicitClockLines,2);assert.equal(out.dateAndClockLines,1);assert.equal(out.eventDateAndClockLines,1)
})
