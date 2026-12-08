import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { createApprovedFlyerSource, flyerSourceUrl } from '../server/approvedFlyers'
import { createEventPhotoApi } from '../server/eventPhotos'
import { eventPhoto, registerLivePhotos } from '../src/controller/eventPhotos'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'
import type { IncomingMessage, ServerResponse } from 'node:http'
const id='11111111-1111-4111-8111-111111111111'
const now=Date.parse('2026-12-08T08:00:00Z')
const event:CampusEvent={id,title:'Fixture workshop',hostName:'Fixture',description:'Public event',location:'Benson',date:'2026-12-09',start:'14:00',end:'15:00'}
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64')
const entry={eventId:id,filename:'poster.png',sha256:createHash('sha256').update(image).digest('hex'),displayApproved:true,redactionReviewed:true,alt:'Fixture flyer: workshop, December 9, 2 PM, Benson.',shape:'flyer',sourceUrl:'https://www.instagram.com/p/Fixture1/'}
const dirs:string[]=[]
function setup(overrides:Record<string,unknown>={}){
 const dir=mkdtempSync(join(tmpdir(),'sq-flyer-'));dirs.push(dir)
 writeFileSync(join(dir,'poster.png'),image)
 writeFileSync(join(dir,'manifest.json'),JSON.stringify([{...entry,...overrides}]))
 let rows=[event]
 const catalog:EventCatalogPort={listUpcoming:async()=>rows,getById:async()=>null,create:vi.fn()}
 return {dir,catalog,hide:()=>{rows=[]}}
}
afterEach(()=>{for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true});registerLivePhotos({})})
describe('approved flyer adapter',()=>{
 it('serves only current catalog event, with original post and no remote fetch',async()=>{
  const f=setup(),source=createApprovedFlyerSource(f.dir,f.catalog,()=>now)!
  expect(await source.list()).toEqual({[id]:{alt:entry.alt,shape:'flyer',sourceUrl:entry.sourceUrl}})
  expect((await source.photoFor(id))?.body).toEqual(image)
  const remote=vi.fn<typeof fetch>()
  const api=createEventPhotoApi(undefined,{flyers:source,fetcher:remote})
  const out:{status?:number;headers?:Record<string,string>;body?:unknown}={}
  const res={writeHead:(status:number,headers:Record<string,string>)=>{out.status=status;out.headers=headers},end:(body?:unknown)=>{out.body=body}} as unknown as ServerResponse
  await api({url:'/api/events/photo/'+id,method:'GET'} as IncomingMessage,res)
  expect(out.status).toBe(200);expect(out.body).toEqual(image);expect(out.headers?.['Cache-Control']).toBe('no-store');expect(remote).not.toHaveBeenCalled()
  f.hide();expect(await source.list()).toEqual({});expect(await source.photoFor(id)).toBeNull()
  await api({url:'/api/events/photo/'+id,method:'GET'} as IncomingMessage,res);expect(out.status).toBe(404)
 })
 it('requires explicit operator permission, safe local bytes and public provenance',()=>{
  for(const fields of [{displayApproved:false},{redactionReviewed:false},{filename:'../poster.png'},{sha256:'0'.repeat(64)},{sourceUrl:'https://instagram.com/p/Fixture1/?token=private'}]){
   const f=setup(fields);expect(()=>createApprovedFlyerSource(f.dir,f.catalog,()=>now)).toThrow()
  }
  const f=setup();rmSync(join(f.dir,'poster.png'));symlinkSync(join(f.dir,'manifest.json'),join(f.dir,'poster.png'))
  expect(()=>createApprovedFlyerSource(f.dir,f.catalog,()=>now)).toThrow()
  expect(createApprovedFlyerSource(undefined,f.catalog)).toBeUndefined()
  expect(flyerSourceUrl('https://evil.example/p/Fixture1/')).toBeNull()
 })
 it('retains legacy photo metadata while accepting portrait shape and safe source link',()=>{
  registerLivePhotos({[id]:{alt:entry.alt,shape:'flyer',sourceUrl:entry.sourceUrl}})
  expect(eventPhoto('Fixture',id)).toEqual({src:'/api/events/photo/'+id,alt:entry.alt,shape:'flyer',sourceUrl:entry.sourceUrl})
  registerLivePhotos({[id]:{alt:'Flyer',shape:'flyer',sourceUrl:'javascript:alert(1)'}})
  expect(eventPhoto('Fixture',id)?.sourceUrl).toBeUndefined()
  registerLivePhotos({[id]:'Original calendar photo'})
  expect(eventPhoto('Fixture',id)?.shape).toBe('square')
 })
})
