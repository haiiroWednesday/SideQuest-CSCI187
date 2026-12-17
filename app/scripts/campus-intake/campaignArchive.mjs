import { campusParts } from './normalize.mjs'

export const maxBytes = 3_000_000

export function readCampaignArchive(xml, now, { source, label, campaignRecords }) {
  if (typeof xml !== 'string' || Buffer.byteLength(xml) > maxBytes ||
      !xml.includes('<title><![CDATA[' + label + ' Archive Feed]]></title>') ||
      !/<\/channel>\s*<\/rss>\s*$/.test(xml)) throw Error('Invalid campaign RSS response')
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
  if (!items.length || items.length > 30 || items.length !== xml.split('<item>').length - 1) throw Error('Unexpected campaign RSS item count')
  const nowLocal = campusParts(now)
  const records = []
  let recognizedIssues = 0
  let eligibleIssues = 0
  let historical = 0
  let cards = 0
  for (const [, item] of items) {
    const link = /<link>(https:\/\/mailchi\.mp\/[a-f0-9]{12}\/[a-z0-9-]+)<\/link>/.exec(item)?.[1]
    const stamp = Date.parse(/<pubDate>([^<]+)<\/pubDate>/.exec(item)?.[1] ?? '')
    const html = /<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/.exec(item)?.[1]
    if (!link || !Number.isFinite(stamp) || !html) throw Error('Unrecognized campaign issue metadata')
    if (stamp > now.getTime()) continue
    eligibleIssues++
    const issue = campaignRecords(html, link, campusParts(new Date(stamp)).date)
    if (issue.recognized) recognizedIssues++
    cards += issue.cards
    for (const record of issue.records) {
      if (record.date < nowLocal.date || (record.date === nowLocal.date && record.start <= nowLocal.time)) historical++
      else records.push(record)
    }
  }
  if (eligibleIssues && !recognizedIssues) {
    throw Error('campaign event section layout unavailable')
  }
  return { source, complete: false, issueCount: items.length, recognizedIssues, cards,
    skippedCards: cards - historical - records.length, historical, records }
}
