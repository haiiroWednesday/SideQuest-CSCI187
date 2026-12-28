// Public event-page evidence for the review pipeline. This module does not fetch
// arbitrary email links, trust an event's audience, or publish to the catalog.
// Caller supplies HTML from an explicitly approved public event page.
import { normalizeOrganizerExport } from './organizerExport.mjs'
const MAX=2_000_000, MAX_NODES=4000
const types = v => Array.isArray(v)?v:[v]
const isEvent=o=>types(o['@type']).some(t=>typeof t==='string'&&/^(?:(?:https?:\/\/schema\.org\/)?(?:Event|BusinessEvent|ChildrensEvent|ComedyEvent|CourseInstance|DanceEvent|EducationEvent|ExhibitionEvent|Festival|FoodEvent|Hackathon|LiteraryEvent|MusicEvent|SaleEvent|ScreeningEvent|SocialEvent|SportsEvent|TheaterEvent|VisualArtsEvent))$/.test(t))
const field=v=>typeof v==='string'&&v.length<=500&&!/[<>\u0000-\u001f]/.test(v)?v.trim():null
const cleanLink=v=>{
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null}catch{return null}
}
function pageIdentity(page) {
  const u=new URL(page)
  if(u.port)return null
  if(['luma.com','lu.ma'].includes(u.hostname)) {
    const m=/^\/([a-zA-Z0-9-]{2,120})\/?$/.exec(u.pathname)
    return m?{providerId:m[1],kind:'luma'}:null
  }
  if(u.hostname==='events.scu.edu') {
    const m=/\/(?:event|events)\/(\d{1,20})(?:[-/]|$)/.exec(u.pathname)
    return m?{providerId:m[1],kind:'livewhale'}:null
  }
  if(u.hostname==='www.eventbrite.com') {
    const m=/^\/e\/[a-z0-9-]+-(\d+)\/?$/i.exec(u.pathname)
    return m?{providerId:m[1],kind:'eventbrite'}:null
  }
  // Devpost's submission period is not an attendable event interval.
  return null
}
function samePage(a,b) {
  const x=cleanLink(a), y=cleanLink(b)
  if(!x||!y)return false
  const u=new URL(x),v=new URL(y),i=pageIdentity(x),j=pageIdentity(y)
  return !!i&&!!j&&i.kind===j.kind&&i.providerId===j.providerId&&
    (u.origin===v.origin||i.kind==='luma')
}
function walk(value,visit) {
  const stack=[value];let n=0
  while(stack.length) {
    const o=stack.pop()
    if(!o||typeof o!=='object')continue
    if(++n>MAX_NODES)throw Error('Structured metadata exceeds node cap')
    if(!Array.isArray(o))visit(o)
    for(const child of Object.values(o))if(child&&typeof child==='object')stack.push(child)
  }
}
function exactTime(v){
  // No floating times/date-only values or inferred offset; strip only a zero fractional second.
  if(typeof v!=='string')return null
  const s=v.replace(/\.0+(?=Z|[+-]\d\d:\d\d$)/,'')
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(s)?s:null
}
function distinctPlace(parts) {
  const unique = new Map()
  for (const part of parts) {
    if (!part) continue
    const key = part.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
    if (!unique.has(key)) unique.set(key, part)
  }
  return field([...unique.values()].join(', ')) || null
}
function place(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||types(value['@type']).some(t=>/VirtualLocation$/.test(t??'')))return null
  const name=field(value.name)
  const address=value.address
  if(typeof address==='string')return distinctPlace([name,field(address)])
  if(!address||typeof address!=='object')return name
  return distinctPlace([name,field(address.streetAddress),field(address.addressLocality),field(address.addressRegion)])
}
function organizer(o){
  if(!o||typeof o!=='object'||Array.isArray(o)||types(o['@type']).some(t=>/Person$/.test(t??'')))return null
  // Only organizational attribution; never copy contact or individual account info.
  return field(o.name)
}
// A publisher can leave the old page scheduled after moving registration.
// Retain its identity for review. Never follow a URL from free text.
function replacementNotice(identity, title) {
  return identity.kind === 'luma' &&
    /\b(?:using a new luma page|moved to (?:a )?new (?:luma |event )?page|use (?:the )?new (?:luma |event )?link instead)\b/i.test(title ?? '')
}
export function eventPageEvidence(html,source,{approvedRead=false,now=new Date()}={}){
  if(!approvedRead)throw Error('Public page read approval required')
  if(typeof html!=='string'||Buffer.byteLength(html)>MAX)throw Error('Invalid event page')
  const page=cleanLink(source?.page),identity=page&&pageIdentity(page)
  if(!identity)throw Error('Unsupported public event page')
  const found=[]
  for(const m of html.matchAll(/<script\b(?=[^>]*\btype\s*=\s*["']application\/ld\+json["'])[^>]*>([\s\S]*?)<\/script>/gi)){
    let data
    try{data=JSON.parse(m[1])}catch{continue}
    walk(data,o=>{
      if(!isEvent(o))return
      const declared=typeof o.url==='string'?o.url:typeof o['@id']==='string'?o['@id']:null
      // A related event in a page's graph cannot inherit this event's identity.
      if(declared&&!samePage(declared,page))return
      const status=String(o.eventStatus??'')
      const online=/OnlineEventAttendanceMode$/.test(String(o.eventAttendanceMode??''))
      found.push({declared,online,row:{occurrenceId:identity.providerId,title:field(o.name),organizer:organizer(o.organizer),
        location:online?null:place(o.location),sourceUrl:page,startsAt:exactTime(o.startDate),endsAt:exactTime(o.endDate),
        status:/EventCancelled$/.test(status)?'canceled':/EventScheduled$/.test(status)?'scheduled':'unknown',
        audience:null}})
    })
  }
  // Without self-identity, allow only one Event object in the entire page.
  const matched=found.filter(x=>x.declared&&samePage(x.declared,page))
  const candidates=matched.length?matched:found.length===1&&!found[0].declared?found:[]
  const records=normalizeOrganizerExport({version:1,provider:source.id,events:candidates.map(x=>x.row)},source,{approvedExport:true,now}).records
  return {source:source.id,page,complete:false,structuredEvents:found.length,records:records.map(r=>({...r,
    reviewState:'held',reasons:[...r.reasons,...(replacementNotice(identity,r.title)?['superseded-page-review']:[]),'public-page-authority-review','source-identity-review','duplicate-review-required'],
    evidenceKind:'public-event-json-ld'}))}
}
