// Students report a post that is not real, and enough reports hide it with no one approving (Dec 3, Cyn).
// The database weighs the reports (supabase/proposals/20261203000000_event_reports_REVIEW_ONLY.sql). This
// server only forwards a report with the reporter's own session and leaves hidden posts out of the catalog.
// Off until SIDEQUEST_REPORTS_ENABLED=true, which is set only after that SQL is applied.
import type { SupabaseClient } from '@supabase/supabase-js'
import { EventCatalogError, type EventCatalogPort } from '../src/model/eventCatalog'
import { isOfficialListing, type ReportReason } from '../src/model/postTrust'
import { supabaseClientFromEnv } from '../src/model/supabaseEventTable'

/** How long the list of hidden posts is reused before the database is asked again. */
export const HIDDEN_TTL_MS = 30_000

export type ReportGateway = {
  /** Records one report from the account behind `token`. Reporting the same post twice is not an error. */
  report(token: string, eventId: string, reason: ReportReason): Promise<void>
  /** The posts enough students reported. */
  hiddenIds(): Promise<ReadonlySet<string>>
}

export function createSupabaseReportGateway(publicClient: SupabaseClient, clientFor: (token: string) => SupabaseClient | null): ReportGateway {
  return {
    async report(token, eventId, reason) {
      const client = clientFor(token)
      if (!client) throw new EventCatalogError('unavailable', 'Reporting is unavailable right now.')
      const { error } = await client.from('event_reports').insert({ event_id: eventId, reason })
      // 23505: this account already reported this post. 23503: the post is gone. Neither needs a second try.
      if (error && error.code !== '23505' && error.code !== '23503') throw new EventCatalogError('unavailable', 'Could not send your report. Try again.')
    },
    async hiddenIds() {
      const { data, error } = await publicClient.rpc('sidequest_hidden_event_ids')
      if (error || !Array.isArray(data)) throw new EventCatalogError('unavailable', 'Could not read reports.')
      return new Set(data.map(row => String((row as { event_id: unknown }).event_id).toLowerCase()))
    },
  }
}

export function createSupabaseReportGatewayFromEnv(env: Readonly<Record<string, string | undefined>>): ReportGateway | null {
  if (env.SIDEQUEST_REPORTS_ENABLED !== 'true') return null
  const publicClient = supabaseClientFromEnv(env)
  if (!publicClient) return null
  return createSupabaseReportGateway(publicClient, token => supabaseClientFromEnv(env, { accessToken: token }))
}

/**
 * The catalog without the posts enough students reported. When reports can't be read, nothing is hidden:
 * a database hiccup must not empty Discover. A report sent from this server clears the cache at once.
 */
export function withHiddenPosts(catalog: EventCatalogPort, gateway: ReportGateway, clock: () => number = Date.now) {
  let cache: { ids: ReadonlySet<string>; at: number } | null = null
  const hidden = async (): Promise<ReadonlySet<string>> => {
    if (cache && clock() - cache.at < HIDDEN_TTL_MS) return cache.ids
    try { cache = { ids: await gateway.hiddenIds(), at: clock() } }
    catch { return cache?.ids ?? new Set() }
    return cache.ids
  }
  const shown = (ids: ReadonlySet<string>, event: { id: string; source?: string }) => isOfficialListing(event) || !ids.has(event.id.toLowerCase())
  const filtered: EventCatalogPort = {
    ...catalog,
    async listUpcoming() {
      const [events, ids] = await Promise.all([catalog.listUpcoming(), hidden()])
      return events.filter(event => shown(ids, event))
    },
    async getById(id) {
      const [event, ids] = await Promise.all([catalog.getById(id), hidden()])
      return event && shown(ids, event) ? event : null
    },
  }
  const reports: ReportGateway = {
    async report(token, eventId, reason) {
      await gateway.report(token, eventId, reason)
      cache = null
    },
    hiddenIds: hidden,
  }
  return { catalog: filtered, reports }
}
