// Public club-sport newsletter cards share the Engineering email template.
// Review only: a calendar card has no stable organizer occurrence ID of its own.
import { campusParts } from './normalize.mjs'
import { calendarBlocks, isoDate, parseTimeRange } from './newsletter.mjs'
const CAMPUS_PLACES=/^(?:Bellomy Field|Stanton(?: Field)?|Sullivan Aquatic Center|Degheri Tennis Center|Malley Center(?: Multipurpose Room)?|Leavey Center)$/i
const SOURCE=/^https:\/\/www\.scu\.edu\/email\/recreation\/club-sports---emails\/[a-z-]+\/$/
export function clubSportsNewsletter(html,{issueUrl,published,now=new Date()}={}){
 if(typeof html!=='string'||Buffer.byteLength(html)>1_000_000||!SOURCE.test(issueUrl??'')||!/^\d{4}-\d\d-\d\d$/.test(published??''))throw Error('Invalid public newsletter')
 const anchor=new Date(published+'T12:00:00Z')
 if(!Number.isFinite(anchor.getTime())||anchor.toISOString().slice(0,10)!==published)throw Error('Invalid issue date')
 const local=campusParts(now)
 const records=[]
 for(const {cells,paragraphs} of calendarBlocks(html)){
  const title=paragraphs[0]?.text,info=paragraphs[1]?.text
  if(!title||!info||title.length>150||info.length>200||/[<>@]/.test(title)||/https?:\/\/|[<>@]/i.test(info))continue
  const date=isoDate(cells[0],Number(cells[1]),published)
  const parsed=parseTimeRange(info)
  const time=parsed && info.startsWith(parsed.passage) ? parsed : null
  // The newsletter's game cards say "10 a.m. at Bellomy Field".
  // Preserve the published place string, never map an away game into campus.
  const rest=time?info.slice(info.indexOf(time.passage)+time.passage.length):info
  const place=/^\s*(?:all day\s*)?(?:at|on)\s+(.+?)\s*$/i.exec(rest)?.[1]?.trim()??null
  const location=place&&CAMPUS_PLACES.test(place)?place:null
  const reasons=['source-identity-review','attendance-and-host-review','duplicate-review-required']
  if(!date)reasons.push('date-unavailable')
  if(!time)reasons.push('start-unavailable')
  if(!time?.end)reasons.push('end-unavailable')
  if(!location)reasons.push('campus-location-unverified')
  if(date && (date<local.date || (date===local.date && time && time.start<=local.time)))reasons.push('already-started')
  if(/\bcancell?ed\b/i.test(title+' '+info))reasons.push('canceled')
  records.push({source:'scu-club-sports-newsletter',issueUrl,title,date,start:time?.start??null,end:time?.end??null,
    location,reviewState:'held',reasons,evidence:{date:cells.join(' '),time:time?.passage??null,location:location?info:null}})
 }
 return {source:'scu-club-sports-newsletter',issueUrl,complete:false,records}
}
