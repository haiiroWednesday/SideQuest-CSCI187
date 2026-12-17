// Discovery only: fixed organizer-linked Mailchimp account/list identifiers.
// No newsletter subscription, private archive access or inferred event occurrences.
import { readPublic } from './independentSources.mjs'
import { inspectCampaignLayout } from './campaignLayout.mjs'
const MAX_BYTES = 3_000_000
const feeds = [
  { id:'scu-vsa-archive', url:'https://us20.campaign-archive.com/feed?u=6857dba4fb10cb90649f7199e&id=aefe098bcf', identity:/\b(?:vsa|vietnamese student association)\b/i },
  { id:'scu-barkada-archive', url:'https://us9.campaign-archive.com/feed?u=6efd22bd01906260cd5c3ebc7&id=4f119c8ae4', identity:/\bbarkada\b/i },
  { id:'scu-mena-archive', url:'https://us7.campaign-archive.com/feed?u=84eb4aee2a8acebecd95074f6&id=768369d233', identity:/\b(?:mena|middle eastern (?:and|&) north african)\b/i },
  { id:'scu-tlc-archive', url:'https://us17.campaign-archive.com/feed?u=7b87107bc34edd7d847a25a33&id=84dd01df9e', identity:/\b(?:tlc|together (?:for|in) ladies (?:of|in) color)\b/i },
]
const labels = ['upcoming events','general meetings','club events','announcements','other opportunities','culture show']
const decode = value => value.replace(/&amp;/gi,'&').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim()
const campaignLink = /^https:\/\/mailchi\.mp\/[a-f0-9]{12}\/[a-z0-9-]{1,180}$/
const clock = /^\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\b/i
const pubDate = value => typeof value==='string' && /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{1,2} [A-Za-z]{3} 20\d{2} \d{2}:\d{2}:\d{2} (?:[+-]\d{4}|GMT|UTC)$/.test(value) && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null

export function inspectCampaignArchive(xml, id, now = new Date()) {
  const feed = feeds.find(row=>row.id===id)
  if (!feed || !Number.isFinite(+now) || typeof xml!=='string' || Buffer.byteLength(xml)>MAX_BYTES ||
      !/<rss\b[^>]*>/.test(xml) || !/<\/channel>\s*<\/rss>\s*$/.test(xml)) throw Error('Invalid public archive')
  const header = xml.slice(0,xml.indexOf('<item>')<0?xml.length:xml.indexOf('<item>'))
  const title = decode(/<title>\s*<!\[CDATA\[([^\]]{1,160})\]\]>\s*<\/title>/.exec(header)?.[1] ?? /<title>([^<]{1,160})<\/title>/.exec(header)?.[1] ?? '')
  if (!title || !feed.identity.test(title) || !/archive feed$/i.test(title)) return { id,status:'identity-review' }
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
  if (!items.length || items.length>30 || items.length!==xml.split('<item>').length-1) throw Error('Invalid archive item count')
  const issues = [], seen = new Set()
  const sectionCounts = Object.fromEntries(labels.map(label=>[label,0]))
  let layoutCards = 0, dateMarkers = 0, timeMarkers = 0, futureIssues = 0
  const layout = inspectCampaignLayout('')
  for (const [,item] of items) {
    const url = /<link>([^<]{1,240})<\/link>/.exec(item)?.[1]
    const published = pubDate(/<pubDate>([^<]+)<\/pubDate>/.exec(item)?.[1])
    const html = /<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/.exec(item)?.[1]
    if (!url || !campaignLink.test(url) || seen.has(url) || published===null || !html) throw Error('Invalid public campaign metadata')
    seen.add(url)
    if (published>+now) {futureIssues++;continue}
    issues.push({url,published})
    const features = inspectCampaignLayout(html)
    for (const key of Object.keys(layout)) layout[key] += features[key]
    // Only emit counts of known structural features, not raw headings, prose,
    // contacts, tracking links, recipient data, or image URLs.
    layoutCards += [...html.matchAll(/<table\b[^>]*\bclass=["']mcnTextBlock["'][^>]*>/gi)].length
    const lines = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi,'')
      .replace(/<br\b[^>]*>|<\/(?:p|div|h[1-6]|td)\s*>|<hr\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,'')
      .split(/\r?\n/).map(decode).filter(Boolean)
    for (const line of lines) {
      const key = line.toLowerCase().replace(/[:!]+$/,'').trim()
      if (labels.includes(key)) sectionCounts[key]++
      if (/^(?:📅|📆|🗓️?|date\s*:)/i.test(line)) dateMarkers++
      if (/^(?:⏰|time\s*:)/i.test(line) || clock.test(line)) timeMarkers++
    }
  }
  issues.sort((a,b)=>b.published-a.published || a.url.localeCompare(b.url))
  const latest=issues[0]
  return {id,status:latest?'readable-discovery-only':'no-current-issue',issueCount:items.length,futureIssues,
    latestIssue:latest?{url:latest.url,published:new Date(latest.published).toISOString()}:null,
    ageDays:latest?Math.floor((+now-latest.published)/86400000):null,layoutCards,dateMarkers,timeMarkers,sectionCounts,layout}
}

export async function probeCampaignDiscovery({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead || !Number.isFinite(+now)) throw Error('Public discovery approval and valid time required')
  const results = []
  for(let offset=0;offset<feeds.length;offset+=2){
    results.push(...await Promise.all(feeds.slice(offset,offset+2).map(async feed=>{
      try{return inspectCampaignArchive(await readPublic(feed.url,'xml',fetchImpl,MAX_BYTES),feed.id,now)}
      catch{return {id:feed.id,status:'archive-unavailable-or-invalid'}}
    })))
  }
  return {version:1,checkedAt:now.toISOString(),published:0,results}
}
