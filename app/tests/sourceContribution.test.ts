import { describe, expect, it } from 'vitest'
import { measureSourceContribution, mergeCampusListings, createCampusCalendarCatalog, type SourceContributionInput, type CampusCalendarSource } from '../server/campusCalendars'
import { createEventCatalog, type CampusEvent } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { scuCalendarId } from '../src/model/scuCalendarId'
import { campusCalendarId } from '../src/model/campusCalendarId'
const now = new Date('2026-12-08T08:00:00Z')
const event = (id: string, title: string, location = 'Benson', start = '14:00'): CampusEvent => ({id,title,hostName:'Fixture Club',description:'Public event',location,date:'2026-12-09',start,end:'16:00'})
const src = (id: string, events: CampusEvent[], status: SourceContributionInput['status']='healthy'): SourceContributionInput => ({id,events,status,lastSuccess:status==='unread'?null:now.toISOString(),sameVenueIsSame:false})
const official = event(scuCalendarId(123),'Workshop')
const mirror = event(campusCalendarId('111111111111'),'Workshop')
const unique = event(campusCalendarId('222222222222'),'Concert')
const shared = event(campusCalendarId('333333333333'),'Social')
const shared2 = {...shared,id:campusCalendarId('444444444444')}
describe('source contribution under the actual catalog reconciliation',()=>{
  it('distinguishes overlap, additional official coverage and leave-one-out value',()=>{
    const inputs=[src('a',[mirror,unique,shared]),src('b',[shared2]),src('empty',[])]
    const r=measureSourceContribution([official],inputs,now,true)
    expect(r).toMatchObject({complete:true,officialCount:1,baselineCount:1,observedCatalogCount:3,observedIncrement:2})
    expect(r.sources[0]).toMatchObject({eligible:3,standalone:3,beyondOfficial:2,matchedOfficial:1,observedLeaveOneOutDelta:1})
    expect(r.sources[1]).toMatchObject({beyondOfficial:1,observedLeaveOneOutDelta:0})
    expect(r.sources[2]).toMatchObject({eligible:0,observedLeaveOneOutDelta:0})
    expect(mergeCampusListings([official],inputs,now)).toHaveLength(r.observedCatalogCount)
  })
  it('failed and unread are unknown; retained snapshots are provisional',()=>{
    const r=measureSourceContribution([official],[src('down',[],'unavailable'),src('retained',[unique],'retained'),src('unread',[],'unread')],now,true)
    expect(r.complete).toBe(false)
    expect(r.sources[0]).toMatchObject({eligible:null,beyondOfficial:null,observedLeaveOneOutDelta:null,comparable:false})
    expect(r.sources[1]).toMatchObject({eligible:1,observedLeaveOneOutDelta:1,comparable:false})
    expect(r.sources[2].eligible).toBeNull()
    expect(measureSourceContribution([], [src('a',[unique])],now,false).sources[0].beyondOfficial).toBeNull()
  })
  it('excludes ended events and distinguishes different known buildings',()=>{
    const other={...mirror,location:'Heafey'}
    const expired={...unique,date:'2026-12-07'}
    const r=measureSourceContribution([official],[src('a',[other,expired])],now,true)
    expect(r.sources[0]).toMatchObject({eligible:1,beyondOfficial:1})
  })
  it('keeps manual baseline distinct from official coverage',()=>{
    const posted=event('manual','Concert')
    const r=measureSourceContribution([official,posted],[src('a',[unique])],now,true)
    expect(r.sources[0]).toMatchObject({beyondOfficial:1,beyondBaseline:0,observedLeaveOneOutDelta:0})
  })
  it('uses runtime snapshot health and reconciled catalog counts without modifying events',async()=>{
    let fail=false,at=now.getTime()
    const source:CampusCalendarSource={kind:'custom',id:'fixture',name:'Fixture',load:async()=>{if(fail)throw Error('offline');return [unique]}}
    const base=createEventCatalog(createInMemoryEventTable(),()=>new Date(at))
    const live=createCampusCalendarCatalog(base,{publish:()=>{}},{sources:[source],clock:()=>at,log:()=>{}})
    expect((await live.sourceContribution(true)).sources[0].status).toBe('unread')
    await live.refresh()
    expect((await live.sourceContribution(true)).observedCatalogCount).toBe((await live.catalog.listUpcoming()).length)
    fail=true;at+=60_000;await live.refresh()
    expect((await live.sourceContribution(true)).sources[0].status).toBe('retained')
    at+=6*60*60_000;await live.refresh()
    expect((await live.sourceContribution(true)).sources[0]).toMatchObject({status:'unavailable',eligible:null})
  })
})
