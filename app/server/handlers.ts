// SERVER COMPOSITION: the one list of API handlers, shared by the production server
// (server/index.ts) and the Vite dev server (vite.config.ts), so the two cannot drift.
// Order matters: each handler answers its own paths and returns false for the rest.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CatalogPublisherPort } from '../src/model/catalogChanged'
import type { EventCatalogPort } from '../src/model/eventCatalog'
import { createCheckedSupabaseEventCatalogFromEnv, createSupabaseEventCatalogFromEnv } from '../src/model/supabaseEventTable'
import { createCatalogApi } from './api'
import { createAiDiscoverApi } from './aiDiscover'
import { createAiAssistApi } from './aiAssist'
import { createAiProviderBudget } from './aiProviderBudget'
import { configureClientIp } from './clientIp'
import { createEmailAuthApi, publicOriginFromEnv } from './emailAuthApi'
import { googleApiOnce } from './googleApi'
import { createGroupApi } from './groupApi'
import { createPersonalApi } from './personalApi'
import { accountsEnabled, createSupabasePersonalGatewayFromEnv } from './personalSupabase'
import { createSignInPolicy } from './signInPolicy'
import { createSocialApiFromEnv } from './socialApi'
import { createSupabaseEmailOtpGatewayFromEnv } from './supabaseEmailAuth'
import { createSupabaseGroupGatewayFromEnv } from './supabaseGroupAccess'
import { withScuCalendar, type EventPhotoSource } from './scuCalendar'
import { createEventPhotoApi } from './eventPhotos'
import { createApprovedFlyerSource, type ApprovedFlyerSource } from './approvedFlyers'
import { withCampusCalendars } from './campusCalendars'
import { createSupabaseReportGatewayFromEnv, withHiddenPosts, type ReportGateway } from './eventReports'

export type RequestHandler = (req: IncomingMessage, res: ServerResponse) => Promise<boolean>
export type NamedHandler = { name: string; handle: RequestHandler }
type Env = Record<string, string | undefined>

export type ServerHandlerOptions = {
  /** Where confirmed catalog writes are announced (the WebSocket hub). */
  publisher?: CatalogPublisherPort
  /** Tests pass their own catalog; the servers build the Supabase one from env. */
  catalog?: EventCatalogPort | null
  /** Host pictures for SCU listings, when the SCU feed is on. */
  photos?: EventPhotoSource
  flyers?: ApprovedFlyerSource
  /** Where students' reports go, when reporting is on (server/eventReports.ts). */
  reports?: ReportGateway
  unavailableSources?: () => string[]
}

/** Shared catalog composition and lifecycle for production and development. */
export function createServerCatalog(env: Env, publisher: CatalogPublisherPort) {
  // Live read-only sources, each behind its own switch: the SCU calendar, then public club calendars.
  const scu = withScuCalendar(createCheckedSupabaseEventCatalogFromEnv(env), env.SIDEQUEST_SCU_FEED_ENABLED, publisher)
  const clubs = withCampusCalendars(scu.catalog, env.SIDEQUEST_CLUB_CALENDARS_ENABLED, publisher)
  const stops = [scu.stop, clubs.stop].filter((stop): stop is () => void => typeof stop === 'function')
  // Posts enough students reported are left out (server/eventReports.ts), once the reports SQL is applied.
  const reportGateway = createSupabaseReportGatewayFromEnv(env)
  const checked = clubs.catalog && reportGateway ? withHiddenPosts(clubs.catalog, reportGateway) : null
  const catalog = checked?.catalog ?? clubs.catalog
  let flyers: ApprovedFlyerSource | undefined
  try { flyers = createApprovedFlyerSource(env.SIDEQUEST_APPROVED_FLYER_DIR, catalog) }
  catch { console.warn('Approved flyer manifest rejected; flyers disabled.') }
  return { catalog, photos: scu.photos, flyers, reports: checked?.reports, unavailableSources: () => [...scu.unavailableSources(), ...clubs.unavailableSources()], stop: stops.length ? () => { for (const stop of stops) stop() } : undefined }
}

/** Every API handler, in the order both servers try them. Static files are not here. */
export function createServerHandlers(env: Env, options: ServerHandlerOptions = {}): NamedHandler[] {
  configureClientIp(env)
  const catalog = options.catalog !== undefined ? options.catalog : createCheckedSupabaseEventCatalogFromEnv(env)
  const authApi = createEmailAuthApi(createSupabaseEmailOtpGatewayFromEnv(env), Date.now,
    { groups: env.SIDEQUEST_GROUPS_ENABLED === 'true', accounts: accountsEnabled(env) },
    createSignInPolicy(env), { publicOrigin: publicOriginFromEnv(env) })
  const personalGateway = createSupabasePersonalGatewayFromEnv(env)
  const personalApi = createPersonalApi(personalGateway)
  // Open invites and find-a-time: off until supabase/proposals/20261125030000_open_invites_REVIEW_ONLY.sql is approved.
  const socialApi = createSocialApiFromEnv(env)
  const groupApi = createGroupApi(createSupabaseGroupGatewayFromEnv(env))
  const budget = createAiProviderBudget(env.SIDEQUEST_AI_DAILY_LIMIT?.trim() ? Number(env.SIDEQUEST_AI_DAILY_LIMIT) : undefined)
  // SIDEQUEST_AI_* names any Responses-API provider (server/aiProvider.ts); OPENAI_API_KEY stays the default key.
  const aiConfig = { apiKey: env.SIDEQUEST_AI_API_KEY || env.OPENAI_API_KEY, model: env.SIDEQUEST_AI_MODEL,
    baseUrl: env.SIDEQUEST_AI_BASE_URL, reasoningEffort: env.SIDEQUEST_AI_REASONING_EFFORT, apiStyle: env.SIDEQUEST_AI_API_STYLE, budget }
  const ai = createAiDiscoverApi(catalog, aiConfig)
  const aiAssist = createAiAssistApi(catalog, aiConfig)
  // Opt-in only after the paired SQL policy and live-session guard are approved.
  const posting = env.SIDEQUEST_POST_AUTH_REQUIRED === 'true' ? {
    gateway: personalGateway ? {
      userFor: (token: string) => personalGateway.userFor(token),
      catalogFor: (token: string) => {
        const scoped = createSupabaseEventCatalogFromEnv(env, { accessToken: token })
        if (!scoped) throw new Error('Posting catalog is unavailable')
        return scoped
      },
    } : null,
    reports: options.reports ?? null,
  } : undefined
  const api = createCatalogApi(catalog, Date.now, options.publisher, posting, options.unavailableSources)
  // Built on the first /api/google/ request, once per environment.
  const google: RequestHandler = async (req, res) =>
    Boolean(req.url?.startsWith('/api/google/')) && await googleApiOnce(env).handle(req, res)
  return [
    { name: 'auth', handle: authApi },
    { name: 'personal', handle: personalApi },
    { name: 'google', handle: google },
    { name: 'social', handle: socialApi },
    { name: 'groups', handle: groupApi },
    { name: 'ai', handle: ai },
    { name: 'ai-assist', handle: aiAssist },
    // Before the catalog: /api/events/photo(s) would otherwise be an unknown catalog endpoint.
    { name: 'photos', handle: createEventPhotoApi(options.photos, { flyers: options.flyers }) },
    { name: 'catalog', handle: api },
  ]
}

/** Tries each handler in order; true when one of them answered. */
export async function runHandlers(handlers: readonly NamedHandler[], req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  for (const handler of handlers) if (await handler.handle(req, res)) return true
  return false
}
