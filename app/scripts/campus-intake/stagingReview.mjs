// Read-only verification of the designated public staging catalog.
import { indexTicketCatalog, ticketCatalogEvidence } from './ticketCatalogEvidence.mjs'
const origin = 'https://sidequest-csci187-rc121-staging.onrender.com'
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const id = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const commit = /^[a-f0-9]{7,40}$/i
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
async function read(path, fetchImpl, maxBytes) {
  const response = await fetchImpl(origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'}})
  if (!response.ok || !(response.headers.get('content-type')??'').toLowerCase().includes('application/json') || !response.body || Number(response.headers.get('content-length'))>maxBytes) {
    await response.body?.cancel().catch(()=>{}); throw Error('Unusable public response')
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
export async function probeStaging({approvedRead=false, ticketReport, fetchImpl=fetch, now=new Date()}={}){
  if(!approvedRead||!Number.isFinite(+now))throw Error('Public staging read approval required')
  const base={version:1,checkedAt:now.toISOString(),published:0,origin}
  let release, rows, availability, after
  try {
    release=await read('/api/version',fetchImpl,64000)
    ;[rows,availability]=await Promise.all([read('/api/events',fetchImpl,4000000),read('/api/catalog/availability',fetchImpl,64000)])
    after=await read('/api/version',fetchImpl,64000)
  } catch {return {...base,status:'staging-unavailable'}}
  if(typeof release?.commit!=='string'||!commit.test(release.commit)||release.commit!==after?.commit)return {...base,status:'release-unverified'}
  const released={...base,release:release.commit}
  if(!Array.isArray(availability?.unavailable)||availability.unavailable.length)return {...released,status:'catalog-availability-unverified'}
  try {rows=validatedCatalog(rows)}catch{return {...released,status:'catalog-invalid'}}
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
    checks.push({category:row.category,page:row.page,status:matches.length>1?'ambiguous':matches.length===1?(details[0].differingFields.length?'detail-review':'present'):distant?'beyond-runtime-window':'not-observed',matches:details})
  }
  return {...released,status:'catalog-received',counts,ticketChecks:checks}
}
