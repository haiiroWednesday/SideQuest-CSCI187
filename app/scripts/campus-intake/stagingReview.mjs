// Read-only verification of the designated public staging catalog.
import { indexTicketCatalog, isMayerTheatreAlias, ticketCatalogEvidence } from './ticketCatalogEvidence.mjs'
import { homeCatalogEvidence } from './presentsHomeEvidence.mjs'
import { combineAvailability, inspectMissingDetails, officialSlotEvidence } from './stagingConsistency.mjs'
const origin = 'https://sidequest-csci187-rc121-staging.onrender.com'
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const id = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const commit = /^[a-f0-9]{7,40}$/i
// Only known public labels from the deployed availability contract may be logged.
const knownSources = new Set(['SCU official calendar','ECP student clubs','Engineering student clubs',
  'Bronco Athletics','Diversity and Inclusion Student Center','Forge Garden','SCU MBA Toastmasters',
  'SCU Graduate Marketing Club','SCU Presents','Campus Recreation fitness classes','Leavey undergraduate newsletter',
  'IEEE events on campus','Graduate Engineering Circuit','SCU ACM','AI Kitchen','SCU XR Club'])
function availabilityReport(value) {
  if (!Array.isArray(value?.unavailable) || value.unavailable.length > 100 || value.unavailable.some(item=>typeof item!=='string')) return null
  const recognized = new Set()
  let unrecognized = 0
  for(const name of value.unavailable){
    if(knownSources.has(name)||/^SCU official calendar \(beyond (?:[1-9]|[1-8]\d) days\)$/.test(name)) recognized.add(name)
    else unrecognized++
  }
  return {unavailable:[...recognized].sort(),unrecognized,healthy:value.unavailable.length===0}
}
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
async function read(path, fetchImpl, maxBytes) {
  const response = await fetchImpl(origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'}})
  if (!response.ok || !(response.headers.get('content-type')??'').toLowerCase().includes('application/json') || !response.body || Number(response.headers.get('content-length'))>maxBytes) {
    await response.body?.cancel().catch(()=>{}); throw Object.assign(Error('Unusable public response'), {status:response.status})
  }
  const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true})
  let bytes=0, text=''
  try {
    while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes)throw Error('Response too large');text+=decoder.decode(value,{stream:true})}
    return JSON.parse(text+decoder.decode())
  } finally {await reader.cancel().catch(()=>{});reader.releaseLock()}
}
function validatedCatalog(rows) {
  if(!Array.isArray(rows)||!rows.length||rows.length>10000)throw Error('Empty or oversized catalog')
  const seen=new Set()
  for(const r of rows){
    if(typeof r?.id!=='string'||!id.test(r.id)||seen.has(r.id.toLowerCase())||typeof r.title!=='string'||!r.title.trim()||typeof r.location!=='string'||!r.location.trim()||!day(r.date)||typeof r.start!=='string'||!clock.test(r.start)||typeof r.end!=='string'||!clock.test(r.end)||r.start>=r.end)throw Error('Invalid catalog row')
    seen.add(r.id.toLowerCase())
  }
  return rows
}
export async function probeStaging({approvedRead=false, ticketReport, homeReport, fetchImpl=fetch, now=new Date()}={}){
  if(!approvedRead||!Number.isFinite(+now))throw Error('Public staging read approval required')
  const base={version:1,checkedAt:now.toISOString(),published:0,origin}
  let release, rows, beforeHealth, afterHealth, after, directChecks=[], recoveryRead
  try {
    release=await read('/api/version',fetchImpl,64000)
    beforeHealth=availabilityReport(await read('/api/catalog/availability',fetchImpl,64000))
    rows=await read('/api/events',fetchImpl,4000000)
    // Validate before attempting any detail queries. Invalid catalogs are handled below.
    try {
      validatedCatalog(rows)
      directChecks=await inspectMissingDetails(homeReport,rows,(path,max)=>read(path,fetchImpl,max),validatedCatalog)
    } catch { /* no detail queries from invalid catalog rows */ }
    afterHealth=availabilityReport(await read('/api/catalog/availability',fetchImpl,64000))
    // One follow-up read only after a missing listing was returned by its detail endpoint.
    // This separates a recovery during startup from a persistent list/detail discrepancy.
    const returned=directChecks.filter(row=>row.status==='detail-returned')
    if(returned.length){
      try {
        const recovered=validatedCatalog(await read('/api/events',fetchImpl,4000000))
        const healthAfterRecovery=availabilityReport(await read('/api/catalog/availability',fetchImpl,64000))
        const recoveryHealth=combineAvailability(afterHealth,healthAfterRecovery)
        const observedIds=new Set(recovered.map(row=>row.id.toLowerCase()))
        recoveryRead={status:'catalog-reread',observedTotal:recovered.length,
          availability:recoveryHealth?.availability??null,availabilityStable:recoveryHealth?.stable??false,
          details:returned.map(row=>{
            const observed=observedIds.has(row.id)
            return {page:row.page,id:row.id,observed,...(!observed?{officialSlotEvidence:officialSlotEvidence(ticketReport,row.page,recovered)}:{})}
          })}
      } catch {recoveryRead={status:'catalog-reread-unavailable'}}
    }
    after=await read('/api/version',fetchImpl,64000)
  } catch {return {...base,status:'staging-unavailable'}}
  if(typeof release?.commit!=='string'||!commit.test(release.commit)||release.commit!==after?.commit)return {...base,status:'release-unverified'}
  const released={...base,release:release.commit}
  const sampled=combineAvailability(beforeHealth,afterHealth)
  if(!sampled)return {...released,status:'catalog-availability-unverified'}
  const health=sampled.availability
  try {rows=validatedCatalog(rows)}catch{return {...released,status:'catalog-invalid',availability:health}}
  const index=indexTicketCatalog(rows)
  const counts={total:rows.length,official:0,independent:0,other:0}
  for(const row of rows){const key=row.id.toLowerCase();counts[key.startsWith('da2f880c-2a83-8d1a-8c04-')?'official':key.startsWith('da2f880c-2a83-8d1a-8c05-')?'independent':'other']++}
  const checks=[]
  for(const row of Array.isArray(ticketReport?.results)?ticketReport.results:[]){
    if(row?.status!=='verified'||!['dance','theatre','music'].includes(row.category)||!day(row.date)||typeof row.start!=='string'||!clock.test(row.start)||typeof row.title!=='string'||typeof row.location!=='string'||typeof row.page!=='string'||!/^https:\/\/scupresents\.scu\.edu\/event\/[a-z0-9-]{1,120}$/.test(row.page))continue
    const matches=ticketCatalogEvidence(index,row.category==='dance'?'scu-presents-dance':'scu-presents-theatre-music',row.page)
    const details=matches.map(event=>({id:event.id,differingFields:['date','start','title','location'].filter(field=>row[field]!==event[field]),endAssumed:event.endAssumed===true}))
    // Runtime uses a 45-day instant horizon. Without an offset here, only label
    // clearly distant dates as beyond it; the boundary itself stays unclassified.
    const distant=Date.parse(row.date+'T00:00:00Z')>+now+45*86400000
    const official = matches.length ? [] : officialSlotEvidence(ticketReport, row.page, rows)?.candidates.filter(candidate =>
      candidate.titleMatches && candidate.sourceUrl &&
      (candidate.venueTextMatches || isMayerTheatreAlias(row.location, candidate.location))) ?? []
    const officialMatches=official.map(candidate=>({id:candidate.id,providerId:candidate.providerId,sourceUrl:candidate.sourceUrl}))
    // A corroborated central-calendar card is already coverage. Keep the
    // independent ID as a separate detail observation; do not merge identities.
    const status=matches.length>1||officialMatches.length>1?'ambiguous':matches.length===1?(details[0].differingFields.length?'detail-review':'present'):
      officialMatches.length===1?'official-slot-match':distant?'beyond-runtime-window':health.healthy?'not-observed':'catalog-incomplete'
    checks.push({category:row.category,page:row.page,status,matches:details,...(officialMatches.length?{officialMatches}:{})})
  }
  return {...released,status:health.healthy?'catalog-received':sampled.stable||health.unrecognized?'catalog-partial':'catalog-health-changed',
    availability:health,availabilityStable:sampled.stable,
    ...(sampled.stable?{}:{availabilitySamples:{before:beforeHealth,after:afterHealth}}),
    ...(health.healthy?{counts}:{observedCounts:counts}),ticketChecks:checks,homeChecks:homeCatalogEvidence(homeReport,rows),directChecks,...(recoveryRead?{recoveryRead}:{})}
}
