// Select a read-only adapter from the registered identity and explicit approval.
// Source collection access is independent of publication approval.
const fixedReaders = new Map([
  ['scu-engineering-newsletter', 'engineering-newsletter'],
  ['scu-presents-dance', 'vivenu-page'],
  ['scu-presents-theatre-music', 'vivenu-page'],
  ['sjsu-concerts-scu', 'sjsu-campus-concerts'],
  ['scu-luma', 'luma-event-pages'],
  ['scu-family-weekend-schedule', 'club-schedule'],
  ['scu-abide-schedule', 'club-schedule'],
  ['scu-nsbe-schedule', 'club-schedule'],
  ['scu-mcc-profiles', 'mcc-profiles'],
  ['scu-gallery-receptions', 'gallery-receptions'],
  ['scu-bewell', 'bewell-training'],
  ['scu-acmw-archive', 'acmw-archive'],
  ['scu-inclusive-newsletter', 'inclusive-newsletter'],
  ['scu-cah-archive', 'cah-archive'],
  ['scu-club-sports-newsletter', 'club-sports-newsletter'],
])

export function independentRoute(source, config) {
  if (!source || ['qlusion', 'scu-livewhale'].includes(source.id) ||
      !config || typeof config !== 'object' || Array.isArray(config) || config.approved !== true) return null
  if (source.adapter === 'google-public-calendar') {
    return config.transport === undefined ? 'google-api' : config.transport === 'public-ics' ? 'public-ics' : null
  }
  if (config.transport !== undefined) return null
  if (fixedReaders.has(source.id)) return fixedReaders.get(source.id) === source.adapter ? 'fixed-reader' : null
  // A separately approved organizer export still uses its existing same-origin
  // JSON contract. This is not a claim that the source exposes a native API.
  return typeof config.url === 'string' ? 'organizer-export' : null
}
