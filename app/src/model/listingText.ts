// MODEL: a listing's own words, as plain text for the event card (Nov 30 for SCU's calendar, Dec 1 for every
// other feed: Cyn wanted every import to carry its real description, read live, never typed in by hand).
// HTML tags are dropped and entities decoded; the card shows the first 600 characters and links to the rest.

/** How much of a listing's own description shows on the card; the rest is on the linked page. */
export const ABOUT_MAX = 600

const entities: Record<string, string> = {
  amp: '&', apos: "'", quot: '"', nbsp: ' ', lt: '<', gt: '>',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
}

export function plainText(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/<[^>]*>/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (!name.startsWith('#')) return Object.hasOwn(entities, name) ? entities[name] : entity
    const code = name[1].toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1))
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : entity
  }).replace(/\s+/g, ' ').trim()
}

/** The first 600 characters of a listing's own text, cut at a word, or '' when it says nothing. */
export function listingIntro(text: string): string {
  const said = text.replace(/\s+/g, ' ').trim()
  return said.length > ABOUT_MAX ? `${said.slice(0, ABOUT_MAX).replace(/\s+\S*$/, '')}…` : said
}
