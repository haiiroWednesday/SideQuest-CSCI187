// A pair of public availability samples bounds, but does not make atomic, a catalog read.
const knownId = /^da2f880c-2a83-8d1a-8c05-[a-f0-9]{12}$/i
const ticketPage = /^https:\/\/scupresents\.scu\.edu\/event\/[a-z0-9-]{1,120}$/

export function combineAvailability(before, after) {
  if (!before || !after) return null
  const stable = before.unrecognized === 0 && after.unrecognized === 0 &&
    before.healthy === after.healthy && JSON.stringify(before.unavailable) === JSON.stringify(after.unavailable)
  return {
    stable,
    availability: {
      unavailable: [...new Set([...before.unavailable, ...after.unavailable])].sort(),
      unrecognized: Math.max(before.unrecognized, after.unrecognized),
      healthy: stable && before.healthy && after.healthy,
    },
  }
}

// Only the bounded, already-verified public homepage identities qualify.
// A returned object is evidence of a detail read, not proof of a catalog slot.
export async function inspectMissingDetails(homeReport, rows, read, validate) {
  if (homeReport?.status !== 'homepage-received' || !Array.isArray(homeReport.results)) return []
  const present = new Set(rows.map(row => row.id.toLowerCase()))
  const seen = new Set(), targets = []
  for (const row of homeReport.results.slice(0, 10)) {
    if (row?.status !== 'homepage-observed' || !Array.isArray(row.checks) || row.checks.length ||
        typeof row.page !== 'string' || !ticketPage.test(row.page) ||
        typeof row.expectedId !== 'string' || !knownId.test(row.expectedId)) continue
    const id = row.expectedId.toLowerCase()
    if (present.has(id) || seen.has(id)) continue
    seen.add(id)
    targets.push({ page: row.page, id })
    if (targets.length === 3) break
  }
  return Promise.all(targets.map(async target => {
    let value
    try { value = await read('/api/events?id=' + encodeURIComponent(target.id), 64_000) }
    catch (error) {
      return { ...target, status: [503, 504].includes(error?.status) ? 'details-unavailable' : 'detail-read-failed' }
    }
    if (value === null) return { ...target, status: 'detail-not-found' }
    try {
      validate([value])
      if (value.id.toLowerCase() !== target.id) throw Error('Wrong detail ID')
      return { ...target, status: 'detail-returned' }
    } catch { return { ...target, status: 'invalid-detail-response' } }
  }))
}

const officialId = /^da2f880c-2a83-8d1a-8c04-([a-f0-9]{12})$/i
const safeText = value => typeof value==='string' && value.length<=500 &&
  !/[<>\u0000-\u001f]/.test(value) && !/https?:\/\/|\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/i.test(value) ? value.trim()||null : null
const normalized = value => typeof value==='string' ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim() : ''

// A same-start official listing is a candidate for explaining a suppressed card.
// Never infer equivalence from a shared building, and never return private/manual posts.
export function officialSlotEvidence(ticketReport, page, catalog) {
  const tickets=Array.isArray(ticketReport?.results)?ticketReport.results.filter(row=>row?.status==='verified'&&row.page===page):[]
  if(tickets.length!==1||!ticketPage.test(page)||typeof tickets[0].date!=='string'||typeof tickets[0].start!=='string')return null
  const ticket=tickets[0], candidates=[]
  for(const row of catalog){
    const match=typeof row?.id==='string'?officialId.exec(row.id):null
    if(!match||row.date!==ticket.date||row.start!==ticket.start)continue
    const providerId=Number.parseInt(match[1],16)
    if(!providerId)continue
    // The official UUID encodes the occurrence number. A canonical description
    // link is corroboration only when its own ID agrees, not a fabricated URL.
    let sourceUrl=null
    const pieces=typeof row.description==='string'?row.description.split('\nSource: '):[]
    if(pieces.length===2){
      try{
        const url=new URL(pieces[1])
        const linked=/\/(?:event|events)\/([1-9]\d*)(?:[-/]|$)/.exec(url.pathname)?.[1]
        if(url.origin==='https://events.scu.edu'&&!url.username&&!url.password&&!url.search&&!url.hash&&Number(linked)===providerId)sourceUrl=url.href
      }catch{/* invalid source suffix is not evidence */}
    }
    const title=safeText(row.title),location=safeText(row.location)
    candidates.push({id:row.id,providerId,sourceUrl,title,location,
      titleMatches:!!title&&normalized(title)===normalized(ticket.title),
      venueTextMatches:!!location&&normalized(location)===normalized(ticket.location)})
  }
  candidates.sort((a,b)=>Number(b.titleMatches)-Number(a.titleMatches)||Number(b.venueTextMatches)-Number(a.venueTextMatches)||a.id.localeCompare(b.id))
  return {count:candidates.length,candidates:candidates.slice(0,12)}
}
