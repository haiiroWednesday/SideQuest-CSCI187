// Opt-in public-source snapshot audit; no user records, production writes or secrets.
import { it, expect } from 'vitest'
import { createCampusCalendarCatalog, CLUB_CALENDARS } from '../server/campusCalendars'
import { createScuCalendarCatalog } from '../server/scuCalendar'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
const run=process.env.SIDEQUEST_LIVE_CONTRIBUTION==='1'?it:it.skip
run('measures live source contribution with existing reconciliation',async()=>{
  const clock=Date.now, publisher={publish:()=>{}}
  const official=createScuCalendarCatalog(createEventCatalog(createInMemoryEventTable()),publisher,{clock})
  await official.refresh()
  const clubs=createCampusCalendarCatalog(official.catalog,publisher,{clock})
  await clubs.refresh()
  const report=await clubs.sourceContribution(official.unavailableSources().length===0)
  console.log('SOURCE_CONTRIBUTION '+JSON.stringify(report))
  expect(report.sources).toHaveLength(CLUB_CALENDARS.length)
  expect(report.observedCatalogCount).toBeGreaterThanOrEqual(report.baselineCount)
  // Failure remains in the report; never declare a fully comparable measurement.
  expect(report.complete).toBe(report.baselineHealthy&&report.sources.every(s=>s.status==='healthy'))
},180_000)
