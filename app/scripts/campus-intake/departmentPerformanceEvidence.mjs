// Discover current department-linked ticket routes on every read.
// No season years, show titles, dates, or event slugs are configured here.
export const DEPARTMENT_PAGES = [
  'https://scupresents.org/university-music-concerts/',
  'https://scupresents.org/university-theatre-and-dance',
]
const ORIGIN = 'https://scupresents.scu.edu'
const pathPattern = /^\/(?:section|event)\/[a-z0-9-]{1,120}$/
const MAX_LINKS = 40
const MAX_EVENTS = 80
// The Music department page is about 3.6 MB decoded. Ticket pages keep their own limits.
const DEPARTMENT_MAX_BYTES = 4_000_000

export function departmentLinks(html) {
  if (typeof html !== 'string' || Buffer.byteLength(html) > DEPARTMENT_MAX_BYTES) throw Error('Invalid department page')
  const links = new Set()
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])([^"']+)\1/gi)) {
    let url
    try { url = new URL(match[2]) } catch { continue }
    if (url.origin === ORIGIN && !url.username && !url.password && !url.search && !url.hash && pathPattern.test(url.pathname)) links.add(url.href)
  }
  if (!links.size || links.size > MAX_LINKS) throw Error('Unexpected department ticket links')
  return [...links]
}

// Free series are deliberately returned as source claims, not fabricated weekly
// occurrences. Keep the publisher's current date/clock text for review only.
function visibleLines(html) {
  return html.replace(/<!--[\s\S]*?-->|<(?:script|style|noscript)\b[^>]*>[\s\S]*?<\/(?:script|style|noscript)>/gi,'')
    .replace(/<br\b[^>]*>|<\/(?:p|h[1-6]|li|div)\s*>/gi,'\n')
    .replace(/<[^>]+>/g,'').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&')
    .replace(/&ndash;|&#8211;|&#x2013;/gi,'–')
    .split(/\r?\n/).map(line=>line.replace(/\s+/g,' ').trim()).filter(Boolean)
}
const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December)'
const dateLine = new RegExp('^'+MONTH+' \\d{1,2}(?:\\s*[-–]\\s*(?:'+MONTH+' )?\\d{1,2})?,? \\d{4}$','i')
const headingDate = new RegExp('^'+MONTH+' \\d{1,2}\\s*[-–]\\s*[^<>@]{1,100}$','i')
const timeLine = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)s?,?\s+\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?$/i
export function freeMusicClaims(html) {
  if (typeof html !== 'string' || Buffer.byteLength(html) > DEPARTMENT_MAX_BYTES) throw Error('Invalid music page')
  const lines = visibleLines(html)
  const start = lines.findIndex(line=>/^Fabulous\s*&\s*Free Series$/i.test(line))
  if (start<0) return {status:'free-section-not-observed',claims:[]}
  const section=lines.slice(start+1)
  const blocks=[]
  for(let i=0;i<section.length;i++){
    const duration=/^(\d{1,3}) Minute (?:in-class|Free) Performances$/i.exec(section[i])
    if(!duration)continue
    const minutes=Number(duration[1])
    if(minutes<1||minutes>240)continue
    const next=section.findIndex((line,j)=>j>i&&/^\d{1,3} Minute (?:in-class|Free) Performances$/i.test(line))
    const following=section.slice(i+1,next<0?Math.min(section.length,i+22):next)
    const dates=following.filter(line=>dateLine.test(line)||/^\d{4}\s*[-–]\s*\d{4} Season$/i.test(line))
    const clocks=following.filter(line=>timeLine.test(line))
    const notices=following.filter(line=>headingDate.test(line)&&!/\b(?:https?|www\.)/i.test(line))
    const venue=following.find(line=>/^(?:Music Recital Hall|Mission Santa Clara|Fess Parker Studio Theatre|Louis B\. Mayer Theatre)$/i.test(line))??null
    const pending=following.some(line=>/^coming soon$/i.test(line))
    const canceled=following.some(line=>/\b(?:canceled|cancelled|postponed)\b/i.test(line))
    blocks.push({durationMinutes:minutes,dateText:[...new Set(dates)],timeText:[...new Set(clocks)],venue,
      notices:[...new Set(notices)],schedulePending:pending,cancellationReview:canceled,reviewState:'held'})
  }
  return {status:blocks.length?'free-claims-received':'free-layout-unverified',claims:blocks}
}

// The actual ticket parser is shared with the existing independent reader.
// Injected dependencies make this discovery layer testable without live requests.
export async function collectDepartmentEvidence({approvedRead=false, now=new Date(), read, discover, parse}={}) {
  if(!approvedRead||!Number.isFinite(+now)||![read,discover,parse].every(fn=>typeof fn==='function'))throw Error('Approved public read required')
  const routes=new Set(), events=new Set(), failures=[], records=[]
  let freeMusic={status:'music-page-unavailable',claims:[]}
  for(const page of DEPARTMENT_PAGES){
    try{
      const html=await read(page,'text/html',DEPARTMENT_MAX_BYTES)
      if(page===DEPARTMENT_PAGES[0])freeMusic=freeMusicClaims(html)
      for(const route of departmentLinks(html))routes.add(route)
    }catch{failures.push({sourceUrl:page,status:'department-unavailable-or-invalid'})}
  }
  if(routes.size>MAX_LINKS)throw Error('Too many department ticket routes')
  const sections=[]
  for(const route of routes){
    if(new URL(route).pathname.startsWith('/event/'))events.add(route)
    else sections.push(route)
  }
  for(let offset=0;offset<sections.length;offset+=4){
    await Promise.all(sections.slice(offset,offset+4).map(async url=>{
      try{
        for(const page of discover(await read(url,'text/html'))){
          const parsed=new URL(page)
          if(parsed.origin!==ORIGIN||parsed.username||parsed.password||parsed.search||parsed.hash||!/^\/event\/[a-z0-9-]{1,120}$/.test(parsed.pathname))throw Error('Invalid section link')
          events.add(parsed.href)
        }
      }catch{failures.push({sourceUrl:url,status:'section-unavailable-or-invalid'})}
    }))
  }
  if(events.size>MAX_EVENTS)throw Error('Too many department showtime pages')
  const pages=[...events].sort(), omitted={}
  for(let offset=0;offset<pages.length;offset+=4){
    const batch=await Promise.all(pages.slice(offset,offset+4).map(async url=>{
      try{return {url,result:parse(await read(url,'text/html'),url,{source:'scu-presents-theatre-music',now})}}
      catch{return {url,error:true}}
    }))
    for(const row of batch){
      if(row.error)failures.push({sourceUrl:row.url,status:'showtime-unavailable-or-invalid'})
      else if(row.result?.record)records.push(row.result.record)
      else {const reason=row.result?.omitted??'unsupported';omitted[reason]=(omitted[reason]??0)+1}
    }
  }
  return {version:1,checkedAt:now.toISOString(),published:0,complete:failures.length===0,
    ticketRoutes:routes.size,showtimePages:pages.length,omitted,failures,records,freeMusic}
}
