// Opt-in read-only comparison against actual public official calendar, not mocked rows.
import { it, expect } from 'vitest'
import { createScuCalendarCatalog, SCU_CALENDAR_FEED } from '../server/scuCalendar'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { scuCalendarId } from '../src/model/scuCalendarId'
const run=process.env.SIDEQUEST_LIVE_HORIZON==='1'?it:it.skip
run('compares actual 45 and 90 day public catalog reads',async()=>{
  const now=new Date(), clock=()=>now.getTime(), publisher={publish:()=>{}}
  async function read(days:number){
    let pages=0, bytes=0
    const fetcher:typeof fetch=async(input,init)=>{
      const url=String(input).replace('%2B90%20days','%2B'+days+'%20days')
      const res=await fetch(url,init);pages++;bytes+=Number(res.headers.get('content-length'))||0
      return res
    }
    const feed=createScuCalendarCatalog(createEventCatalog(createInMemoryEventTable(),()=>now),publisher,{fetcher,clock})
    await feed.refresh()
    expect(feed.unavailableSources(),days+' day calendar read must succeed').toEqual([])
    const events=await feed.catalog.listUpcoming()
    return {events,pages,bytes}
  }
  expect(SCU_CALENDAR_FEED).toContain('%2B90%20days')
  const short=await read(45),long=await read(90)
  const ids=new Set(short.events.map(e=>e.id))
  const longIds=new Set(long.events.map(e=>e.id))
  const added=long.events.filter(e=>!ids.has(e.id)),missing=short.events.filter(e=>!longIds.has(e.id))
  const target=long.events.find(e=>e.id===scuCalendarId(506204))
  console.log('HORIZON_AUDIT '+JSON.stringify({asOf:now.toISOString(),short:short.events.length,long:long.events.length,shortPages:short.pages,longPages:long.pages,added:added.length,shortOnly:missing.length,latest:long.events.at(-1)?.date,fair:target&&{id:target.id,title:target.title,date:target.date,start:target.start,end:target.end,location:target.location},additionalSamples:added.slice(0,12).map(e=>({title:e.title,date:e.date,start:e.start,location:e.location}))}))
  expect(long.events.length).toBeGreaterThanOrEqual(short.events.length)
  // Do not make a permanent assertion about an event that will naturally expire.
  const days=(Date.parse('2027-02-03T22:00:00Z')-now.getTime())/86400000
  if(days>45&&days<89)expect(target).toMatchObject({date:'2027-02-03',start:'14:00',end:'17:00'})
},120_000)
