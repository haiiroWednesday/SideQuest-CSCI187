// Types for the engineering newsletter parser (newsletter.mjs), so the live server can reuse it.
export type NewsletterRow = {
  source: string; issue: string; issueUrl: string; part: 'calendar' | 'announcement'
  title: string; date: string | null; start: string | null; end: string | null
  location: string | null; speaker: string | null; links: string[]
}
export function parseEngineeringNewsletter(html: string, issue: { code: string; url: string; published: string }): NewsletterRow[]
export function parseTimeRange(text: string): { start: string; end: string | null; passage: string } | null
