// Read-only discovery of alternate public publishing routes. No logins, private feeds,
// attendee data, mail subscription, or publication. Network destinations are fixed.
import { pathToFileURL } from 'node:url'
const LIMIT = 2_000_000
const decode = s => s.replace(/&amp;/g, '&').replace(/&#38;/g, '&')
export function publicLinks(html, base) {
  const out = new Set()
  for (const m of html.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/gi)) {
    try {
      const u = new URL(decode(m[1]), base)
      if (u.protocol !== 'https:' || u.username || u.password) continue
      u.hash = ''
      const h = u.hostname
      if (h === 'linktr.ee' || h === 'luma.com' || h === 'lu.ma' ||
          h === 'calendar.google.com' || h === 'eepurl.com' ||
          /(?:^|\.)(?:list-manage|campaign-archive)\.com$/.test(h) ||
          h === 'www.mccscu.com' && u.pathname.startsWith('/cultural-clubs/') ||
          h === 'docs.google.com' && u.pathname.startsWith('/forms/')) {
        // Record publishing/registration links only; never read submitted form responses.
        if (/\/(?:edit|responses)(?:\/|$)/.test(u.pathname)) continue
        if (h === 'calendar.google.com' && !['/calendar/embed','/calendar/u/0/r','/calendar'].includes(u.pathname)) continue
        // Strip tracking parameters; only retain organizer identifiers required to resolve an explicitly public route.
        if ([...u.searchParams.keys()].some(key => !['src','cid','ctz','u','id'].includes(key) && !/^utm_[a-z_]+$/i.test(key))) continue
        for (const key of [...u.searchParams.keys()]) if (/^utm_[a-z_]+$/i.test(key)) u.searchParams.delete(key)
        out.add(u.href)
      }
    } catch { /* malformed link */ }
  }
  return [...out].sort()
}
export function publicArchive(signup) {
  const u = new URL(signup)
  if (!/^[a-z0-9.-]+\.list-manage\.com$/.test(u.hostname) || !/^\/subscribe\/?$/.test(u.pathname)) return null
  const account = u.searchParams.get('u'), list = u.searchParams.get('id')
  if (!/^[a-f0-9]{20,40}$/.test(account ?? '') || !/^[a-f0-9]{8,20}$/.test(list ?? '')) return null
  return 'https://' + u.hostname.replace(/\.list-manage\.com$/, '.campaign-archive.com') + '/home/?u=' + account + '&id=' + list
}
export function lumaCalendarId(html, slug) {
  const raw = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html)?.[1]
  if (!raw) return null
  let data
  try { data = JSON.parse(raw) } catch { return null }
  const found = new Set()
  const visit = (o, depth = 0) => {
    if (!o || typeof o !== 'object' || depth > 30) return
    if (!Array.isArray(o)) {
      const name = o.slug ?? o.url ?? o.path
      const id = o.api_id ?? o.calendar_id
      if ([slug, '/' + slug, 'https://luma.com/' + slug, 'https://lu.ma/' + slug].includes(name) && /^cal-[A-Za-z0-9]+$/.test(id ?? '')) found.add(id)
    }
    for (const v of Object.values(o)) visit(v, depth+1)
  }
  visit(data)
  return found.size === 1 ? [...found][0] : null
}

// A public discovery city is a route to organizer/event pages, not a campus catalog.
// Resolve the identifier from the actual public page, never a private user subscription.
export function lumaCityId(html, slug) {
  const raw = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(html)?.[1]
  if (!raw) return null
  let data
  try { data=JSON.parse(raw) } catch { return null }
  const found = new Set()
  function visit(o, depth=0) {
    if (!o || typeof o !== 'object' || depth>30) return
    if (!Array.isArray(o)) {
      const id=o.api_id ?? o.discover_place_api_id
      const name=o.slug ?? o.url ?? o.path
      if ([slug,'/'+slug,'https://luma.com/'+slug,'https://lu.ma/'+slug].includes(name) && /^discplace-[A-Za-z0-9-]+$/.test(id??'')) found.add(id)
    }
    for (const v of Object.values(o)) visit(v,depth+1)
  }
  visit(data)
  return found.size===1 ? [...found][0] : null
}
// Broad regional calendars are discovery-only. Match campus venue/address, not a
// mention of an alumnus, speaker or sponsor in a description. A match still needs review.
export function campusIcsLeads(text) {
  if (!text.trimEnd().endsWith('END:VCALENDAR')) throw Error('Incomplete calendar')
  const blocks=[...text.replace(/\r?\n[ \t]/g,'').matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)]
  const campus=/\b(?:Santa Clara University|500\s+(?:El Camino Real|ECR)|(?:SCU|Santa Clara University)[ ,:-]+(?:Heafey|Benson|SCDI|Lucas|Leavey|Shapell))\b/i
  const leads=[]
  for (const [,block] of blocks) {
    if (/^CLASS:(?:PRIVATE|CONFIDENTIAL)\s*$/im.test(block) || /^STATUS:CANCELLED\s*$/im.test(block)) continue
    const place=/^LOCATION(?:;[^:\r\n]*)?:(.*)$/im.exec(block)?.[1]??''
    if (!campus.test(place)) continue
    const raw=/^URL(?:;[^:\r\n]*)?:(.*)$/im.exec(block)?.[1]?.trim()
    try {
      const u=new URL(raw)
      if (u.protocol!=='https:' || !['luma.com','lu.ma'].includes(u.hostname) || u.username || u.password || !/^\/[A-Za-z0-9-]{2,120}$/.test(u.pathname)) continue
      u.search=''; u.hash=''
      leads.push(u.href)
    } catch {}
  }
  return {components:blocks.length, campusLeads:[...new Set(leads)]}
}


// Follow publisher-hosted web copies of newsletters instead of requiring inbox access.
// Only exact approved SCU archive origins and email paths; no tracking URLs or forms.
export function newsletterIssueLinks(html,base) {
  const out=new Set()
  for(const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    try {
      const u=new URL(decode(m[1]),base)
      if(u.origin!=='https://www.scu.edu'||u.username||u.password||u.search||u.hash||
         !/^\/email\/[a-z0-9-]+\/(?:[a-z0-9-]+\/){0,4}$/i.test(u.pathname))continue
      out.add(u.href)
    } catch {}
  }
  return [...out]
}
export function publicEventLinks(html,base) {
  const out=new Set()
  for(const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    try {
      const u=new URL(decode(m[1]),base)
      if(u.protocol!=='https:'||u.username||u.password)continue
      const path=u.pathname,host=u.hostname
      if(!(host==='events.scu.edu'&&/\/(?:event|events)\/\d+(?:[-/]|$)/.test(path)||
        ['luma.com','lu.ma'].includes(host)&&/^\/[a-zA-Z0-9-]{2,120}$/.test(path)||
        host==='www.eventbrite.com'&&/^\/e\/[a-z0-9-]+-\d+\/?$/i.test(path)||
        /^[a-z0-9-]+\.devpost\.com$/.test(host)&&host!=='www.devpost.com'&&path==='/'))continue
      // Query-bearing invitation/registration links may be personal. Never strip a
      // secret token and treat the result as permission. Only known tracking keys.
      if([...u.searchParams.keys()].some(k=>!/^utm_[a-z_]+$/i.test(k)))continue
      u.search='';u.hash=''
      out.add(u.href)
    }catch{}
  }
  return [...out].sort()
}


// An explicitly linked public group calendar only. Never turn a private calendar
// link, a token-bearing invitation, or a user calendar identifier into a feed URL.
export function googleGroupFeed(value) {
  try {
    const u=new URL(value)
    if(u.origin!=='https://calendar.google.com'||u.username||u.password||u.pathname!=='/calendar/embed'||
       [...u.searchParams.keys()].some(k=>!['src','ctz'].includes(k))||u.searchParams.getAll('src').length!==1||u.hash)return null
    const id=u.searchParams.get('src')
    if(!/^c_[a-z0-9]{20,100}@group\.calendar\.google\.com$/.test(id??''))return null
    return 'https://calendar.google.com/calendar/ical/'+encodeURIComponent(id)+'/public/basic.ics'
  }catch{return null}
}
// Audit counts, not event normalization or publishing. Counts only, no payload logging.
export function publicCalendarAudit(body) {
  if(!/^BEGIN:VCALENDAR\r?\n/.test(body)||!body.trimEnd().endsWith('END:VCALENDAR'))return {validIcs:false}
  const blocks=[...body.replace(/\r?\n[ \t]/g,'').matchAll(/BEGIN:VEVENT\r?\n([\s\S]*?)END:VEVENT/g)]
  const visible=blocks.filter(([,b])=>!/^CLASS:(?:PRIVATE|CONFIDENTIAL)\s*$/im.test(b))
  return {validIcs:true,publicOrUnspecifiedComponents:visible.length,
    explicitUtcStarts:visible.filter(([,b])=>/^DTSTART:\d{8}T\d{6}Z\r?$/im.test(b)).length}
}

const allowed = h => ['www.mccscu.com','www.scuswe.com','scuswe.com','linktr.ee','luma.com','lu.ma','api.lu.ma','calendar.google.com','eepurl.com','www.scu.edu','scuacm.github.io'].includes(h) || /^[a-z0-9.-]+\.(?:list-manage|campaign-archive)\.com$/.test(h)
async function get(url) {
  let u = new URL(url)
  for (let i=0;i<4;i++) {
    if (u.protocol !== 'https:' || u.username || u.password || !allowed(u.hostname)) throw Error('unapproved redirect')
    const r = await fetch(u, { redirect:'manual', signal:AbortSignal.timeout(15000), headers:{'User-Agent':'SideQuest-Source-Audit/1.0'} })
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      await r.body?.cancel(); u = new URL(r.headers.get('location'),u); continue
    }
    const type=r.headers.get('content-type')??''
    if (!r.ok || !r.body) { await r.body?.cancel(); return {url:u.href,status:r.status,type,text:''} }
    const reader=r.body.getReader(),decoder=new TextDecoder()
    let bytes=0,text=''
    try {
      for (;;) {
        const {done,value}=await reader.read(); if(done) break
        bytes+=value.byteLength; if(bytes>LIMIT) throw Error('response exceeds cap')
        text+=decoder.decode(value,{stream:true})
      }
      text+=decoder.decode()
    } finally {await reader.cancel().catch(()=>{});reader.releaseLock()}
    return {url:u.href,status:r.status,type,text}
  }
  throw Error('redirect cap')
}
async function probe(name,url,extra=()=>({})) {
  try {
    const r=await get(url)
    const result={name,status:r.status,type:r.type, ...extra(r)}
    console.log(JSON.stringify(result))
    return r
  } catch (e) { console.log(JSON.stringify({name,error:e.message})); return null }
}
async function main() {
  const mcc=await probe('MCC directory','https://www.mccscu.com/cultural-clubs',r=>({clubPages:publicLinks(r.text,r.url).filter(u=>new URL(u).hostname==='www.mccscu.com')}))
  const pages=mcc?publicLinks(mcc.text,mcc.url).filter(u=>new URL(u).hostname==='www.mccscu.com').slice(0,20):[]
  for(const url of pages) {
    await probe('MCC club '+new URL(url).pathname,url,r=>({routes:publicLinks(r.text,r.url).filter(u=>new URL(u).hostname!=='www.mccscu.com')}))
  }
  await probe('MCC calendar page JSON','https://www.mccscu.com/calendar-events?format=json',r=>{
    let keys=[];try{keys=Object.keys(JSON.parse(r.text)).slice(0,20)}catch{}
    return {keys,hasStructuredEvents:keys.includes('items')}
  })
  // Public organizer-linked channels identified in the MCC umbrella's own Linktree.
  // The source URL is independently observed, not a guessed or enumerated calendar ID.
  const csa=googleGroupFeed('https://calendar.google.com/calendar/embed?ctz=America%2FLos_Angeles&src=c_9f88967d71877bda25f01bcb583a32c70327d9dde11b5f8c762fb2c8cffb8cd1%40group.calendar.google.com')
  if(csa)await probe('CSA organizer-linked public calendar',csa,r=>publicCalendarAudit(r.text))
  for(const [name,signup] of [
    ['Barkada','https://eepurl.us9.list-manage.com/subscribe?id=4f119c8ae4&u=6efd22bd01906260cd5c3ebc7'],
    ['MENA','https://scu.us7.list-manage.com/subscribe?id=768369d233&u=84eb4aee2a8acebecd95074f6'],
    ['Ciocca Student Advisory Board','https://scu.us21.list-manage.com/subscribe?id=ba96867b4d&u=035ef993c49f6856d288827b6']
  ]) {
    const archive=publicArchive(signup)
    if(archive)await probe(name+' public newsletter archive',archive,r=>({
      campaignLinks:new Set([...r.text.matchAll(/https:\/\/[a-z0-9.-]+\.campaign-archive\.com\/\?[^"'< ]+/gi)].map(m=>m[0])).size
    }))
  }
  const swe=await probe('SWE newsletter signup','https://eepurl.com/chejv9',r=>({archiveCandidate:publicArchive(r.url)}))
  if(swe){const archive=publicArchive(swe.url);if(archive)await probe('SWE public newsletter archive',archive,r=>({campaignLinks:(r.text.match(/campaign-archive\.com\/\?[^"'< ]+/g)??[]).length}))}
  await probe('VSA public newsletter archive','https://gmail.us20.campaign-archive.com/home/?u=6857dba4fb10cb90649f7199e&id=aefe098bcf',r=>({campaignLinks:(r.text.match(/campaign-archive\.com\/\?[^"'< ]+/g)??[]).length}))
  await probe('SWE website sitemap','https://www.scuswe.com/sitemap.xml',r=>({eventPaths:[...r.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).filter(u=>/event|calendar|news/i.test(u)).slice(0,20)}))
  // Follow public, organizer-published links before using a regional feed.
  await probe('SCU organization directory','https://www.scu.edu/csi/organizations/directory/',r=>({routes:publicLinks(r.text,r.url).filter(u=>/luma\.com|lu\.ma|linktr\.ee|list-manage/.test(new URL(u).hostname))}))
  await probe('Engineering Circuit public newsletter','https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/',r=>({routes:publicLinks(r.text,r.url).filter(u=>['luma.com','lu.ma','linktr.ee'].includes(new URL(u).hostname))}))
  for(const [name,url] of [
    ['Recreation newsletters','https://www.scu.edu/recreation/about/newsletters/'],
    ['Club Sports newsletters','https://www.scu.edu/recreation/clubsports/club-sports-newsletters/'],
    ['Ignatian Center newsletters','https://www.scu.edu/ic/media--publications/newsletters/'],
    ['Bronco Prep Guides','https://www.scu.edu/orientation/guides/'],
  ]) {
    const archive=await probe(name,url,r=>({issues:newsletterIssueLinks(r.text,r.url)}))
    // Bounded representative sample; not assumed to be current or complete.
    const issues=archive?newsletterIssueLinks(archive.text,archive.url).slice(0,4):[]
    for(const issue of issues)await probe(name+' issue',issue,r=>({
      issue:r.url,eventLinks:publicEventLinks(r.text,r.url),
      calendarCards:(r.text.match(/class\s*=\s*["']cal-table["']/gi)??[]).length,
      calendarFields:[...new Set([...r.text.matchAll(/class\s*=\s*["']([^"']*(?:cal-date|cal-event)[^"']*)["']/gi)].map(m=>m[1]))].slice(0,20)
    }))
  }
  await probe('ACM Hack for Humanity organizer site','https://scuacm.github.io/',r=>({eventLinks:publicEventLinks(r.text,r.url)}))
  const city=await probe('Luma public SF discovery page','https://luma.com/sf',r=>({cityId:lumaCityId(r.text,'sf')}))
  const cityId=city&&lumaCityId(city.text,'sf')
  if(cityId)await probe('Luma regional public subscription','https://api.lu.ma/ics/get?entity=discover&id='+cityId,r=>campusIcsLeads(r.text))
  for(const [name,slug] of [['Silicon Valley Entrepreneurs','sve'],['TechEquity AI community','techequity-ai-community'],['San Jose Gen AI','sanjose'],['Silicon Valley AI Hub','SVAIHub'],['South Bay Systems','southbaysystems']]) {
    const page=await probe(name+' public calendar','https://luma.com/'+slug,r=>({calendarId:lumaCalendarId(r.text,slug)}))
    const id=page&&lumaCalendarId(page.text,slug)
    if(id)await probe(name+' public subscription','https://api.lu.ma/ics/get?entity=calendar&id='+id,r=>campusIcsLeads(r.text))
  }
  const luma=await probe('Graduate Marketing Club Luma','https://luma.com/scugmc',r=>({calendarId:lumaCalendarId(r.text,'scugmc')}))
  const id=luma&&lumaCalendarId(luma.text,'scugmc')
  if(id)await probe('Graduate Marketing Club public subscription','https://api.lu.ma/ics/get?entity=calendar&id='+id,r=>({validIcs:r.text.trimEnd().endsWith('END:VCALENDAR'),components:(r.text.match(/^BEGIN:VEVENT\r?$/gm)??[]).length}))
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main()
