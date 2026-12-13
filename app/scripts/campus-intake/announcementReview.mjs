// Review-only boundary for an authenticated, publisher-approved announcement gateway.
// The gateway must authenticate the original publisher and redact raw mail BEFORE
// producing this envelope. An HMAC authenticates the gateway, not the email sender.
// No transport, inbox, database, network requests, or automatic publication here.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { normalizeOrganizerExport } from './organizerExport.mjs'

const MAX_BYTES=64_000, MAX_EVENTS=50, MAX_AGE=300_000
const ID=/^[a-z][a-z0-9-]{1,63}$/
const TOKEN=/^[A-Za-z0-9._:@-]{1,160}$/
const digest=s=>createHash('sha256').update(s).digest('hex')
const exactKeys=(o,keys)=>o && typeof o==='object' && !Array.isArray(o) &&
  Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k))

// Structured public announcement format, not a general MIME or NLP parser.
// Every field must occur as an exact labeled line in the redacted announcement.
const labels=['Event','Organizer','Location','Starts','Ends','Audience','Status','Event ID','Public URL']
const unsafe=/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]|\b(?:private invite|invite only|members only|personal invitation|do not forward|confidential|verification code|password|unsubscribe|attendee list)\b|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b(?:https?:\/\/)(?![^\s]*$)/i
function validSource(source) {
  if(!source||!ID.test(source.id??'')||source.reuseApproved!==true||
     !Array.isArray(source.publicOrigins)||!source.publicOrigins.length) return false
  return source.publicOrigins.every(origin=>{
    try { const u=new URL(origin);return u.protocol==='https:' && u.origin===origin && !u.username && !u.password }
    catch {return false}
  })
}
export function publicPath(url) {
  return /^\/[a-z0-9._~/-]+$/i.test(url.pathname) &&
    !/\/(?:private|invite|ticket|checkout|edit|responses|unsubscribe)(?:\/|$)/i.test(url.pathname)
}
function publicLink(value,source) {
  try {
    const u=new URL(value)
    return u.protocol==='https:' && source.publicOrigins.includes(u.origin) &&
      !u.username&&!u.password&&!u.search&&!u.hash&&u.pathname!=='/'&&
      publicPath(u) && u.href===value
      ? u.href:null
  } catch {return null}
}
function parseBlock(block,source) {
  if(typeof block!=='string'||block.length>4000) return null
  const fields=new Map()
  for(const line of block.split(/\r?\n/)) {
    const at=line.indexOf(': ')
    if(at<1)return null
    const key=line.slice(0,at),value=line.slice(at+2).trim()
    if(!labels.includes(key)||fields.has(key)||!value||value.length>500) return null
    if(key!=='Public URL'&&(unsafe.test(value)||/https?:\/\//i.test(value)))return null
    fields.set(key,value)
  }
  if(fields.size!==labels.length)return null
  const sourceUrl=publicLink(fields.get('Public URL'),source)
  if(!sourceUrl||!TOKEN.test(fields.get('Event ID'))||
    !['public','scu-students'].includes(fields.get('Audience'))||
    !['scheduled','canceled'].includes(fields.get('Status')))return null
  // Do not trust identifiers or eligibility merely because a line says so;
  // records remain held until an independent reviewer confirms the evidence.
  return { occurrenceId:fields.get('Event ID'),title:fields.get('Event'),organizer:fields.get('Organizer'),
    location:fields.get('Location'),startsAt:fields.get('Starts')==='unknown'?null:fields.get('Starts'),
    endsAt:fields.get('Ends')==='unknown'?null:fields.get('Ends'),audience:fields.get('Audience'),
    status:fields.get('Status'),sourceUrl }
}
export function createAnnouncementReview({ sources, secret, clock=Date.now }={}) {
  if(!Array.isArray(sources)||sources.some(s=>!validSource(s))||
    new Set(sources.map(s=>s.id)).size!==sources.length)throw Error('Invalid approved announcement sources')
  if(typeof secret!=='string'||Buffer.byteLength(secret)<32)throw Error('Gateway key required')
  const registry=new Map(sources.map(s=>[s.id,s]))
  // In-memory receipt ledger is deliberately pilot-only; a production gateway
  // must use a durable atomic store with expiry and publisher verification.
  const receipts=new Map()
  return function review(raw,signature) {
    if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_BYTES||!/^sha256=[a-f0-9]{64}$/.test(signature??''))
      throw Error('Invalid announcement envelope')
    const expected=createHmac('sha256',secret).update(raw).digest()
    if(!timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex')))throw Error('Invalid gateway signature')
    let env
    try {env=JSON.parse(raw)}catch{throw Error('Invalid announcement envelope')}
    if(!exactKeys(env,['version','sourceId','deliveryId','issuedAt','blocks'])||env.version!==1||
      !TOKEN.test(env.deliveryId??'')||!Array.isArray(env.blocks)||env.blocks.length>MAX_EVENTS||
      typeof env.issuedAt!=='string'||!registry.has(env.sourceId))throw Error('Unapproved announcement envelope')
    const now=clock(),issued=Date.parse(env.issuedAt)
    if(!Number.isFinite(issued)||issued>now||now-issued>MAX_AGE)throw Error('Expired announcement envelope')
    const key=digest(env.sourceId+'\n'+env.deliveryId)
    for(const [id,time] of receipts)if(now-time>MAX_AGE)receipts.delete(id)
    if(receipts.has(key))return { duplicateDelivery:true, records:[], rejected:0 }
    if(receipts.size>=10_000)throw Error('Receipt capacity reached')
    const source=registry.get(env.sourceId)
    const rows=env.blocks.map(block=>parseBlock(block,source)).filter(Boolean)
    // Preserve the existing approved export normalizer. Do not weaken its
    // same-origin rule: normalize separately for every configured origin.
    const records=[]
    for(const origin of source.publicOrigins) {
      const events=rows.filter(row=>new URL(row.sourceUrl).origin===origin)
      if(!events.length)continue
      const snapshot=normalizeOrganizerExport({version:1,provider:source.id,events},
        {id:source.id,page:origin},{approvedExport:true,now:new Date(now)})
      for(const row of snapshot.records) records.push({...row,reviewState:'held',
        reasons:[...row.reasons,'announcement-authority-review','source-identity-review','duplicate-review-required']})
    }
    // Same source/occurrence delivered via different public origins is a conflict
    // for review, not permission to merge or mutate a canonical catalog event.
    const counts=new Map()
    for(const row of records)counts.set(row.occurrenceKey,(counts.get(row.occurrenceKey)??0)+1)
    for(const row of records)if(counts.get(row.occurrenceKey)>1&&!row.reasons.includes('source-record-conflict'))row.reasons.push('source-record-conflict')
    receipts.set(key,now)
    return {duplicateDelivery:false,source:source.id,checkedAt:new Date(now).toISOString(),
      complete:false,received:env.blocks.length,rejected:env.blocks.length-rows.length,
      // Fingerprints are private review deduplication hints, not public IDs.
      records:records.map(row=>({...row,evidenceFingerprint:digest(JSON.stringify([row.occurrenceKey,row.title,row.location,row.startEpochSeconds,row.endEpochSeconds,row.sourceUrl,row.reasons]))}))}
  }
}
