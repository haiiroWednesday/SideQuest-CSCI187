// Read-only independent collection. Configuration is per source, never a global permission.
import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { collectEngineeringNewsletters, collectOrganizerFeed } from './campus-intake/independentSources.mjs'
import { collectScuPresents } from './campus-intake/scuPresents.mjs'
import { collectSjsuConcerts } from './campus-intake/sjsuConcerts.mjs'
import { collectSchedules } from './campus-intake/publisherSchedules.mjs'
import { collectBeWell } from './campus-intake/beWell.mjs'
import { collectInclusiveNewsletters } from './campus-intake/inclusiveNewsletter.mjs'
import { collectLumaPages } from './campus-intake/lumaPages.mjs'
import { collectArtsArchive } from './campus-intake/artsArchive.mjs'
import { collectClubSports } from './campus-intake/clubSportsArchive.mjs'
import { collectAcmwArchive } from './campus-intake/acmwArchive.mjs'
import { collectPublicGoogleCalendar } from './campus-intake/googlePublicCalendar.mjs'

const registry = JSON.parse(await readFile(new URL('../data/campus-event-sources.json', import.meta.url), 'utf8'))
const newsletters = new Map([
  ['scu-mcc-profiles', options => collectSchedules('scu-mcc-profiles', options)],
  ['scu-gallery-receptions', options => collectSchedules('scu-gallery-receptions', options)],
  ['scu-bewell', collectBeWell],
  ['scu-acmw-archive', collectAcmwArchive],
  ['scu-inclusive-newsletter', collectInclusiveNewsletters],
  ['scu-cah-archive', collectArtsArchive],
  ['scu-club-sports-newsletter', collectClubSports],
])
const args = process.argv.slice(2)
const usage = 'Usage: node app/scripts/refresh-independent-events.mjs [--approved-read --output PATH]'
async function main() {
  if (!args.length) {
    console.log('Independent sources are disabled by default. Configure approved public feeds per source.')
    return
  }
  if (args.length !== 3 || args[0] !== '--approved-read' || args[1] !== '--output' || !args[2] || args[2].startsWith('-')) throw new Error(usage)
  const config = JSON.parse(process.env.SIDEQUEST_INDEPENDENT_FEEDS ?? '{}')
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Invalid source approval configuration')
  const entries = Object.entries(config)
  if (!entries.length || entries.length > 20) throw new Error('No approved independent sources or too many configured sources')
  const now = new Date()
  const results = await Promise.all(entries.map(async ([id, value]) => {
    const source = registry.sources.find(s => s.id === id)
    const supported = source && !['qlusion', 'scu-livewhale'].includes(id) &&
      value?.approved === true &&
      (value.transport === undefined || (source.adapter === 'google-public-calendar' && value.transport === 'public-ics')) &&
      (['google-public-calendar', 'scu-presents-dance', 'engineering-newsletter', 'sjsu-campus-concerts'].includes(source.adapter) ||
        newsletters.has(id) || id === 'scu-luma' ||
        typeof value.url === 'string')
    if (!supported) return { id: source?.id ?? 'unknown', status:'failed', reason:'invalid-or-unapproved-source', checkedAt:now.toISOString() }
    try {
      let snapshot
      if (id === 'scu-engineering-newsletter') snapshot = await collectEngineeringNewsletters({approvedRead:true, now})
      else if (id === 'scu-presents-dance') snapshot = await collectScuPresents({approvedRead:true,now})
      else if (id === 'sjsu-concerts-scu') snapshot = await collectSjsuConcerts({approvedRead:true,now})
      else if (id === 'scu-luma') snapshot = await collectLumaPages({ approvedRead: true, now, slugs: value.slugs })
      else if (newsletters.has(id)) snapshot = await newsletters.get(id)({ approvedRead: true, now })
      else if (value.transport === 'public-ics') {
        const { collectPublicIcs } = await import('./campus-intake/publicIcs.mjs')
        snapshot = await collectPublicIcs(source, { approvedRead: true, now })
      } else if (source.adapter === 'google-public-calendar') snapshot = await collectPublicGoogleCalendar(source, {
        approvedRead:true, now, apiKey:process.env.SIDEQUEST_GOOGLE_PUBLIC_CALENDAR_API_KEY,
      })
      else snapshot = await collectOrganizerFeed(source,value.url,{approvedRead:true, now})
      return { id, status: snapshot.failures?.length ? 'partial' : 'received', snapshot }
    } catch {
      // Failure is explicit; do not leak URLs or credentials in logs, or imply cancellation.
      return { id, status:'failed', checkedAt:now.toISOString() }
    }
  }))
  const output = resolve(args[2]), temporary = output + '.tmp-' + process.pid
  await mkdir(dirname(output),{recursive:true})
  try {
    await writeFile(temporary,JSON.stringify({version:1,checkedAt:now.toISOString(),published:0,results},null,2)+'\n',{flag:'wx'})
    await rename(temporary,output)
  } catch (error) { await rm(temporary,{force:true}); throw error }
  console.log(JSON.stringify(results.map(r => ({id:r.id,status:r.status,candidates:r.snapshot?.records.length ?? 0}))))
  if (results.some(r => r.status !== 'received')) process.exitCode = 1
}
try { await main() } catch (error) {
  // Parse errors can quote private configuration or a local path.
  console.error(error.message === usage ? usage : 'Independent collection failed. Check configuration and output path.')
  process.exitCode = 1
}
