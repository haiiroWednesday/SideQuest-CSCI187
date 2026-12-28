// A bounded public contract probe, separate from scheduled collection. No credentials,
// private pages, raw HTML artifacts, catalog writes, or automatic publication.
import { readPublic } from './independentSources.mjs'
import { discoverPresentsPages, parsePresentsPage } from './scuPresents.mjs'

const origin = 'https://scupresents.scu.edu'
const cases = [
  { category:'dance', section:'/section/test-3-1h2q', source:'scu-presents-dance', path:'/event/images-2027-32k3l8',
    title:'Images 2027', date:'2027-02-04', start:'20:00', location:'Louis B. Mayer', instant:'2027-02-05T04:00:00Z' },
  { category:'theatre', section:'/section/test-2-nriz', source:'scu-presents-theatre-music', path:'/event/winter-one-act-festival-lbpfni',
    title:'Winter One Act Festival', date:'2027-02-13', start:'14:00', location:'Fess Parker Studio Theatre', instant:'2027-02-13T22:00:00Z' },
  { category:'music', section:'/section/test-1-4vd3', source:'scu-presents-theatre-music', path:'/event/faculty-recital-series-carl-schultz-ttzqs6',
    title:'Faculty Recital Series: Carl Schultz', date:'2027-01-22', start:'19:30', location:'Music Recital Hall', instant:'2027-01-23T03:30:00Z' },
]

export async function probePresentsPublic({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead || !Number.isFinite(+now)) throw Error('Public probe approval and valid time required')
  const results = []
  for (const item of cases) {
    const base = { category:item.category, page:origin+item.path }
    if (+now >= Date.parse(item.instant)) { results.push({...base,status:'historical-known-answer'}); continue }
    if (Date.parse(item.instant) >= +now + 90*86400000) { results.push({...base,status:'outside-review-window'}); continue }
    let pages
    try { pages = discoverPresentsPages(await readPublic(origin+item.section,'text/html',fetchImpl)) }
    catch { results.push({...base,status:'section-unavailable-or-invalid'}); continue }
    if (!pages.includes(base.page)) { results.push({...base,status:'known-page-not-indexed',indexedPages:pages.length}); continue }
    let parsed
    try { parsed = parsePresentsPage(await readPublic(base.page,'text/html',fetchImpl),base.page,{source:item.source,now}) }
    catch { results.push({...base,status:'page-unavailable-or-invalid',indexedPages:pages.length}); continue }
    const row = parsed.record
    if (!row) { results.push({...base,status:'known-page-not-reviewable',indexedPages:pages.length,omitted:parsed.omitted}); continue }
    const differingFields = ['title','date','start','location'].filter(field=>row[field]!==item[field])
    results.push({...base,status:differingFields.length?'publisher-claim-changed':'verified',indexedPages:pages.length,
      differingFields, title:row.title,date:row.date,start:row.start,location:row.location,end:row.end,reviewState:row.reviewState})
  }
  return { version:1,checkedAt:now.toISOString(),published:0,results }
}
