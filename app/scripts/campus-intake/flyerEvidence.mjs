// Convert an authorized flyer transcription (human or OCR output) into field evidence.
// A transcript is untrusted and does not establish the original image's meaning.
// No model calls, scraping, arbitrary URL fetching, or publication.
import { parseTimeRange } from './newsletter.mjs'
import { instagramPostUrl } from './instagram.mjs'
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
const FIELD_LABEL=/^\s*(date|when|time|starts?|ends?|location|venue|where)\s*:\s*(.+?)\s*$/i
const validDay=s=>{
 if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s))return false
 const d=new Date(s+'T12:00:00Z')
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s
}
function dateValue(text,postedOn){
 const raw=text.trim()
 if(validDay(raw))return raw
 let m=/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(raw)
 let month,day,year
 if(m){month=+m[1];day=+m[2];year=m[3]?+m[3]:null}
 else{
  m=/^(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)?,?\s*([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i.exec(raw)
  if(!m)return null
  month=months.indexOf(m[1].slice(0,3).toLowerCase())+1;day=+m[2];year=m[3]?+m[3]:null
 }
 if(!month||month>12||day<1||day>31)return null
 const y=Number(postedOn.slice(0,4))
 for(const candidate of year?[year]:[y,y+1]){
  const date=String(candidate).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0')
  if(!validDay(date))continue
  const delta=(Date.parse(date)-Date.parse(postedOn))/86400000
  if(year||delta>=-2&&delta<=180)return date
 }
 return null
}
const placeValue=s=>s.length<=120&&!/[<>\u0000-\u001f@]|https?:\/\/|\b(?:tbd|tba|to be announced|zoom|private)\b/i.test(s)?s:null
function extract(text,kind,postedOn,ref){
 const fields={date:[],start:[],end:[],location:[]}
 const add=(field,value,passage)=>{if(value)fields[field].push({value,source:kind,passage,...(ref?{imageRef:ref}:{})})}
 for(const line of text.normalize('NFKC').split(/\r?\n/)){
  const m=FIELD_LABEL.exec(line)
  if(!m)continue
  const key=m[1].toLowerCase(),value=m[2].trim()
  if(key==='date'||key==='when')add('date',dateValue(value,postedOn),line)
  else if(['location','venue','where'].includes(key))add('location',placeValue(value),line)
  else{
   // A label must describe event timing, not entry/registration or a deadline.
   const parsed=parseTimeRange(value)
   if(!parsed)continue
   if(key.startsWith('end')){if(!parsed.end)add('end',parsed.start,line)}
   else{add('start',parsed.start,line);add('end',parsed.end,line)}
  }
 }
 return fields
}
export function collectFlyerEvidence({postUrl,postedOn,caption='',transcript='',imageRef,authorized=false}={}){
 if(!authorized)throw Error('Approved organizer or reviewer submission required')
 const url=instagramPostUrl(postUrl)
 if(!url||!validDay(postedOn)||typeof caption!=='string'||caption.length>2200||typeof transcript!=='string'||transcript.length>12000||
   typeof imageRef!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(imageRef)||imageRef.includes('..'))throw Error('Invalid flyer evidence')
 const a=extract(caption,'caption',postedOn),b=extract(transcript,'flyer-transcript',postedOn,imageRef)
 const fields=Object.fromEntries(Object.keys(a).map(field=>{
  const values=[...a[field],...b[field]]
  const distinct=new Set(values.map(v=>v.value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()))
  return [field,{state:distinct.size===0?'missing':distinct.size>1?'disputed':'unverified',values}]
 }))
 const reasons=['transcription-review-required','source-identity-review','eligibility-review','duplicate-review-required']
 if(fields.start.state==='missing')reasons.push('start-unavailable')
 if(fields.end.state==='missing')reasons.push('end-unavailable')
 if(fields.date.state==='missing')reasons.push('date-unavailable')
 if(Object.values(fields).some(f=>f.state==='disputed'))reasons.push('field-conflict')
 const start=fields.start.values[0]?.value,end=fields.end.values[0]?.value
 if(start&&end&&end<=start)reasons.push('invalid-interval')
 // All values remain private review evidence until someone reads the actual image.
 // Even agreement between caption and transcript is not independent corroboration.
 return {source:'instagram',postUrl:url,imageRef,fields,reviewState:'held',reasons}
}
