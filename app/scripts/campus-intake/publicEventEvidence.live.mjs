// Actual public organizer pages; historical events are deliberately review-only.
import {eventPageEvidence} from './publicEventEvidence.mjs'
const sources=[
 {id:'luma-hack-a-stack-review',page:'https://luma.com/ogfcovu2'},
 {id:'luma-marketing-review',page:'https://luma.com/m8mlwquh'},
 {id:'scu-hack-for-humanity-review',page:'https://events.scu.edu/school-of-engineering/event/372533-hack-for-humanity-2026-127758'}
]
for(const source of sources){
 try{
  const r=await fetch(source.page,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'text/html'}})
  if(!r.ok||!r.body||!(r.headers.get('content-type')??'').includes('text/html')){await r.body?.cancel();console.log(JSON.stringify({source:source.id,status:r.status}));continue}
  const reader=r.body.getReader(),decoder=new TextDecoder();let bytes=0,html=''
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2_000_000)throw Error('response exceeds cap');html+=decoder.decode(value,{stream:true})}html+=decoder.decode()}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  const out=eventPageEvidence(html,source,{approvedRead:true})
  console.log(JSON.stringify({source:source.id,status:r.status,structuredEvents:out.structuredEvents,records:out.records.map(e=>({start:e.start,end:e.end,date:e.date,reviewState:e.reviewState,reasons:e.reasons}))}))
 }catch(e){console.log(JSON.stringify({source:source.id,error:e.message}))}
}

import {clubSportsNewsletter} from './clubSportsNewsletter.mjs'
import {readPublic} from './independentSources.mjs'
const issueUrl='https://www.scu.edu/email/recreation/club-sports---emails/october-club-sports-news/'
try{
 const html=await readPublic(issueUrl,'text/html',fetch)
 const r=clubSportsNewsletter(html,{issueUrl,published:'2026-10-01'})
 console.log(JSON.stringify({source:r.source,cards:r.records.length,verifiedStarts:r.records.filter(e=>e.start).length,verifiedCampusPlaces:r.records.filter(e=>e.location).length,publishedEnds:r.records.filter(e=>e.end).length,records:r.records.map(e=>({title:e.title,date:e.date,start:e.start,end:e.end,location:e.location,reasons:e.reasons}))}))
}catch(e){console.log(JSON.stringify({source:'scu-club-sports-newsletter',error:e.message}))}

// Three fixed showtime known answers, from public sections and individual pages.
import { probePresentsPublic } from './presentsPublicProbe.mjs'
const presents = await probePresentsPublic({ approvedRead:true })
console.log(JSON.stringify({ source:'scu-presents-public-contract', ...presents }))
const active = presents.results.filter(row=>!['historical-known-answer','outside-review-window'].includes(row.status))
if (active.some(row=>row.status!=='verified')) {
  console.log('::warning::SCU Presents public contract not fully verified; inspect the per-page status. No live coverage or publication claim.')
}

import { probeCampaignDiscovery } from './campaignDiscovery.mjs'
console.log(JSON.stringify({ source:'mcc-campaign-discovery', ...await probeCampaignDiscovery({ approvedRead:true }) }))

import { inspectPresentsHome } from './presentsHomeEvidence.mjs'
let homeReport
try {
  homeReport = inspectPresentsHome(await readPublic('https://scupresents.scu.edu/','text/html',fetch,2_000_000),presents)
} catch { homeReport = {status:'homepage-unavailable'} }
console.log(JSON.stringify({source:'scu-presents-home-evidence',published:0,...homeReport}))
import { probeStaging } from './stagingReview.mjs'
console.log(JSON.stringify({ source:'public-staging-review', ...await probeStaging({ approvedRead:true, ticketReport:presents, homeReport }) }))
