// Structural diagnostics for public newsletter bodies. Counts are not event claims.
const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?'
const monthDay = new RegExp('\\b'+month+'\\s+(?:[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?\\b','i')
const numericDate = /\b(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])(?:\/20\d{2})?\b/
const explicitClock = /\b(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(?:a\.?m\.?|p\.?m\.?)\b/i
const weekday = /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i
const eventWords = /\b(?:meeting|social|workshop|rehearsal|practice|performance|show|night|celebration|gathering|concert|game)\b/i
const deadline = /\b(?:deadline|due|register by|apply by|rsvp by|sign up by|last day)\b/i
const decode = text => text.replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/&amp;/gi,'&').replace(/&ndash;|&mdash;|&#8211;|&#8212;/gi,'-').replace(/\s+/g,' ').trim()
export function inspectCampaignLayout(html) {
  if(typeof html!=='string'||Buffer.byteLength(html)>3_000_000)throw Error('Invalid public issue body')
  const visible=html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<head\b[\s\S]*?<\/head>/gi,'')
  const imageCount=[...visible.matchAll(/<img\b[^>]*>/gi)].length
  const descriptiveImageCount=[...visible.matchAll(/<img\b[^>]*>/gi)].filter(([tag])=>{
    const alt=/\balt\s*=\s*(["'])(.*?)\1/i.exec(tag)?.[2]
    return typeof alt==='string'&&decode(alt).length>=12&&!/^image\s*$/i.test(decode(alt))
  }).length
  // Break at explicit text boundaries, not every inline formatting element.
  const lines=visible.replace(/<br\b[^>]*>|<\/(?:p|div|h[1-6]|td|li|tr)\s*>|<hr\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,'').split(/\r?\n/).map(decode).filter(Boolean)
  const result={imageCount,descriptiveImageCount,textLines:lines.length,monthDateLines:0,numericDateLines:0,weekdayLines:0,explicitClockLines:0,dateAndClockLines:0,eventDateAndClockLines:0,deadlineDateAndClockLines:0}
  for(const line of lines){
    const m=monthDay.test(line), n=numericDate.test(line), c=explicitClock.test(line), w=weekday.test(line)
    if(m)result.monthDateLines++
    if(n)result.numericDateLines++
    if(w)result.weekdayLines++
    if(c)result.explicitClockLines++
    if((m||n)&&c){
      result.dateAndClockLines++
      if(deadline.test(line))result.deadlineDateAndClockLines++
      else if(eventWords.test(line))result.eventDateAndClockLines++
    }
  }
  return result
}
