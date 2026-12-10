// Operator-provisioned, rights-approved event flyers; no Instagram login, scraping,
// arbitrary URL proxy, upload endpoint or public directory. Disabled unless configured.
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { isUpcoming, type EventCatalogPort } from '../src/model/eventCatalog'
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
const MAX_BYTES=1_500_000, MAX_TOTAL=20_000_000, MAX_ROWS=100
type Flyer = { body: Buffer; type: string; alt: string; shape: 'flyer'|'square'|'wide'; sourceUrl: string }
export type FlyerMetadata = Pick<Flyer,'alt'|'shape'|'sourceUrl'>
export type ApprovedFlyerSource = { list(): Promise<Record<string,FlyerMetadata>>; photoFor(id:string): Promise<Flyer|null> }

export function flyerSourceUrl(value: unknown): string | null {
  if(typeof value!=='string')return null
  try {
    const u=new URL(value)
    if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return null
    if(['www.instagram.com','instagram.com'].includes(u.hostname)&&/^\/(?:p|reel)\/[A-Za-z0-9_-]{5,40}\/?$/.test(u.pathname))return 'https://www.instagram.com'+u.pathname.replace(/\/?$/,'/')
    if(['luma.com','lu.ma'].includes(u.hostname)&&/^\/[A-Za-z0-9-]{2,120}\/?$/.test(u.pathname))return u.href
    if(u.hostname==='events.scu.edu'&&/\/(?:event|events)\/[1-9]\d*(?:[-/]|$)/.test(u.pathname))return u.href
    return null
  }catch{return null}
}
function rasterType(bytes:Buffer):string|null {
  if(bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR')return 'image/png'
  if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217)return 'image/jpeg'
  if(bytes.length>=16&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp'
  return null
}
function readBounded(root:string,name:string,cap:number):Buffer {
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(name)||name.includes('..'))throw Error('Invalid approved flyer filename')
  const path=resolve(root,name), stat=lstatSync(path)
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>cap||dirname(realpathSync(path))!==root)throw Error('Invalid approved flyer file')
  const bytes=readFileSync(path)
  if(bytes.length>cap)throw Error('Approved flyer exceeds cap')
  return bytes
}
export function createApprovedFlyerSource(directory:string|undefined,catalog:EventCatalogPort|null,clock=Date.now):ApprovedFlyerSource|undefined {
  if(!directory||!catalog)return undefined
  const root=realpathSync(directory)
  const manifest:unknown=JSON.parse(readBounded(root,'manifest.json',100_000).toString('utf8'))
  if(!Array.isArray(manifest)||manifest.length>MAX_ROWS)throw Error('Invalid approved flyer manifest')
  const records=new Map<string,Flyer>()
  let total=0
  for(const row of manifest) {
    if(!row||typeof row!=='object'||!ID.test(row.eventId??'')||records.has(row.eventId)||row.displayApproved!==true||
       row.redactionReviewed!==true||typeof row.filename!=='string'||typeof row.sha256!=='string'||
       !/^[a-f0-9]{64}$/.test(row.sha256)||typeof row.alt!=='string'||!row.alt.trim()||row.alt.length>500||
       /[<>\u0000-\u001f]/.test(row.alt)||!['flyer','wide','square'].includes(row.shape))throw Error('Invalid approved flyer record')
    const sourceUrl=flyerSourceUrl(row.sourceUrl)
    if(!sourceUrl)throw Error('Invalid flyer provenance')
    const body=readBounded(root,row.filename,MAX_BYTES)
    const type=rasterType(body)
    if(!type||createHash('sha256').update(body).digest('hex')!==row.sha256)throw Error('Invalid approved flyer bytes')
    total+=body.length
    if(total>MAX_TOTAL)throw Error('Approved flyer memory cap reached')
    records.set(row.eventId,{body,type,alt:row.alt,shape:row.shape,sourceUrl})
  }
  // Filter using the current public catalog, including its hidden-post policy.
  // A withdrawn/expired/unknown event cannot be accessed just by knowing its UUID.
  const visible=async()=>new Set((await catalog.listUpcoming()).filter(e=>isUpcoming(e,new Date(clock()))).map(e=>e.id.toLowerCase()))
  return {
    async list(){const ids=await visible();return Object.fromEntries([...records].filter(([id])=>ids.has(id)).map(([id,{alt,shape,sourceUrl}])=>[id,{alt,shape,sourceUrl}]))},
    async photoFor(id){const key=id.toLowerCase(),record=records.get(key);return record&&(await visible()).has(key)?record:null}
  }
}
