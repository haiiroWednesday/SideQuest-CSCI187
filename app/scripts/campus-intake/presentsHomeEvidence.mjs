// Diagnose the exact homepage input used by the live SCU Presents reader.
// Only report known public showtimes; never log the embedded seller payload.
import { createHash } from 'node:crypto'
const home = 'https://scupresents.scu.edu/'
const pattern = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
const page = /^https:\/\/scupresents\.scu\.edu\/event\/([a-z0-9-]{1,120})$/
const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
const clock = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
function slot(instant) {
  const p=Object.fromEntries(clock.formatToParts(instant).map(x=>[x.type,x.value]))
  return {date:p.year+'-'+p.month+'-'+p.day,start:p.hour+':'+p.minute}
}
export function inspectPresentsHome(html, ticketReport, now = new Date()) {
  if(typeof html!=='string'||Buffer.byteLength(html)>2_000_000||!Number.isFinite(+now))throw Error('Invalid homepage input')
  const match=pattern.exec(html)
  if(!match)throw Error('Homepage show list unavailable')
  const rows=JSON.parse(match[1])?.props?.pageProps?.sellerPage?.events
  if(!Array.isArray(rows)||rows.length>1000||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw Error('Invalid homepage show list')
  const results=[]
  for(const ticket of (ticketReport?.results??[]).slice(0,10)) {
    const slug=typeof ticket?.page==='string'?page.exec(ticket.page)?.[1]:null
    if(!slug||ticket.status!=='verified')continue
    const base={page:home+'event/'+slug}
    const matches=rows.filter(row=>text(row.url)===slug)
    if(matches.length!==1){results.push({...base,status:matches.length?'homepage-ambiguous':'homepage-not-observed',matches:matches.length});continue}
    const row=matches[0], start=new Date(text(row.start)), end=new Date(text(row.end))
    const checks=[]
    const title=text(row.name), location=text(row.locationName)
    if(!title||!location||title.length>120||location.length>200)checks.push('invalid-required-fields')
    if(row.eventType!==undefined&&row.eventType!=='SINGLE')checks.push('non-single-event')
    if(!Number.isFinite(+start))checks.push('invalid-start')
    else {
      const s=slot(start)
      if(s.date!==ticket.date||s.start!==ticket.start)checks.push('ticket-home-start-conflict')
      if(+start>=+now+45*86400000)checks.push('beyond-runtime-window')
      const realEnd=row.showEndTime===true&&end>start
      if(realEnd&&slot(end).date!==s.date)checks.push('cross-day-end')
      if((realEnd?+end:+start+7200000)<=+now)checks.push('already-ended')
    }
    const expectedId=Number.isFinite(+start)?'da2f880c-2a83-8d1a-8c05-'+createHash('sha256').update(`scu-presents\n${text(row._id)||slug}\n${start.toISOString()}`).digest('hex').slice(0,12):null
    results.push({...base,status:'homepage-observed',checks,expectedId,explicitEnd:row.showEndTime===true&&end>start})
  }
  return {status:'homepage-received',showCount:rows.length,results}
}

// A computed ID is only a lookup key. Report whether that exact ID was actually
// observed in the supplied catalog; never claim a new event or merge a card.
export function homeCatalogEvidence(homeReport, catalog) {
  if(homeReport?.status!=='homepage-received'||!Array.isArray(homeReport.results))return []
  const ids=new Set(catalog.map(row=>row.id.toLowerCase()))
  return homeReport.results.slice(0,10).flatMap(row=>{
    if(typeof row?.page!=='string'||!page.test(row.page))return []
    const expected=typeof row.expectedId==='string'&&/^da2f880c-2a83-8d1a-8c05-[a-f0-9]{12}$/.test(row.expectedId)?row.expectedId:null
    return [{page:row.page,expectedIdObserved:expected?ids.has(expected):null}]
  })
}
