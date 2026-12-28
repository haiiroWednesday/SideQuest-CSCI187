// Exact public ticket-page corroboration for live SCU Presents cards.
// The runtime appends this label to the description; a URL in free text is not proof.
const sourceLabel = '\nCalendar: '
const ticketPage = /^https:\/\/scupresents\.scu\.edu\/event\/[a-z0-9-]{1,120}$/
const liveId = /^da2f880c-2a83-8d1a-8c05-[0-9a-f]{12}$/i
const officialId = /^da2f880c-2a83-8d1a-8c04-([0-9a-f]{12})$/i
export const isPresentsSource = source => ['scu-presents-dance', 'scu-presents-theatre-music'].includes(source)
export const isPresentsTicket = (source, url) => isPresentsSource(source) && typeof url === 'string' && ticketPage.test(url)

// The box office omits "Theatre" from the name used by the campus map and official calendar.
export function isMayerTheatreAlias(ticketVenue, catalogVenue) {
  return /^louis b\.? mayer$/i.test(ticketVenue) && /^louis b\.? mayer theatre$/i.test(catalogVenue)
}

// An official card's source link must name the occurrence encoded by its UUID.
export function officialCalendarEvidence(row) {
  const match = typeof row?.id === 'string' && officialId.exec(row.id)
  const providerId = match && Number.parseInt(match[1], 16)
  if (!providerId) return null
  const pieces = typeof row.description === 'string' ? row.description.split('\nSource: ') : []
  if (pieces.length === 2) {
    try {
      const url = new URL(pieces[1])
      const linked = /\/(?:event|events)\/([1-9]\d*)(?:[-/]|$)/.exec(url.pathname)?.[1]
      if (url.origin === 'https://events.scu.edu' && !url.username && !url.password &&
          !url.search && !url.hash && Number(linked) === providerId) return { providerId, sourceUrl: url.href }
    } catch { /* Keep uncorroborated IDs visible only in the staging diagnostic. */ }
  }
  return { providerId, sourceUrl: null }
}

export function indexTicketCatalog(catalog) {
  const index = new Map()
  for (const event of catalog) {
    if (typeof event?.id !== 'string' || !liveId.test(event.id) || event.hostName !== 'SCU Presents' ||
        typeof event.description !== 'string') continue
    const pieces = event.description.split(sourceLabel)
    if (pieces.length !== 2 || !ticketPage.test(pieces[1])) continue
    const matches = index.get(pieces[1]) ?? []
    matches.push(event)
    index.set(pieces[1], matches)
  }
  return index
}

export function ticketCatalogEvidence(index, source, url) {
  return isPresentsTicket(source, url) ? index.get(url) ?? [] : []
}
