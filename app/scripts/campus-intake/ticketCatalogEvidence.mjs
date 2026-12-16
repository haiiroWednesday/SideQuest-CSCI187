// Exact public ticket-page corroboration for live SCU Presents cards.
// The runtime appends this label to the description; a URL in free text is not proof.
const sourceLabel = '\nCalendar: '
const ticketPage = /^https:\/\/scupresents\.scu\.edu\/event\/[a-z0-9-]{1,120}$/
const liveId = /^da2f880c-2a83-8d1a-8c05-[0-9a-f]{12}$/i
export const isPresentsSource = source => ['scu-presents-dance', 'scu-presents-theatre-music'].includes(source)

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
  return isPresentsSource(source) && typeof url === 'string' && ticketPage.test(url) ? index.get(url) ?? [] : []
}
