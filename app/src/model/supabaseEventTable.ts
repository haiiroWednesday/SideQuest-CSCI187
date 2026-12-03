/// <reference types="vite/client" />
// SERVER-ONLY ADAPTER: map the shared catalog to Supabase public.events.
// Use a publishable or legacy anonymous key, limited by SQL grants and RLS.
// Never expose privileged keys or Supabase configuration in the browser bundle.
// Browser requests use the same-origin HTTP catalog API.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createEventCatalog, type EventCatalogPort, type EventRow, type EventTable, type NewEventRow } from './eventCatalog'

const EVENT_COLUMNS = 'id,title,host_name,description,location,event_date,start_time,end_time'
// Legacy optional metadata columns from a withdrawn proposal; never required for normal posts.
const ACCESS_COLUMNS = ',organizer,contact,accessibility,host_kind'
// Host-set tags (free food, guest speaker, ...), added by 20261125020000_event_tags.sql.
const TAG_COLUMNS = ',tags,tags_by'
// How to attend ('dropin' or NULL), added by supabase/proposals/20261126000000_event_attend_REVIEW_ONLY.sql (review only, not applied).
const ATTEND_COLUMNS = ',attend'

type PostgrestLikeError = { code?: string; message?: string } | null

// True when the live table has not had the posting-policy migration yet.
// 42703 is Postgres "undefined column"; PGRST204 is PostgREST's "column not in the schema cache".
export function isMissingAccessColumn(error: PostgrestLikeError): boolean {
  if (!error) return false
  if (error.code !== '42703' && error.code !== 'PGRST204') return false
  return /organizer|contact|accessibility|host_kind/i.test(error.message ?? '')
}

// True when the live table has no tags column yet (same error codes as above).
export function isMissingTagsColumn(error: PostgrestLikeError): boolean {
  if (!error) return false
  if (error.code !== '42703' && error.code !== 'PGRST204') return false
  return /\btags(_by)?\b/i.test(error.message ?? '')
}

// True when the live table has no attend column yet (same error codes as above).
export function isMissingAttendColumn(error: PostgrestLikeError): boolean {
  if (!error) return false
  if (error.code !== '42703' && error.code !== 'PGRST204') return false
  return /\battend\b/i.test(error.message ?? '')
}

/** A complete schema probe, or all unknown if the final read failed. */
export type EventSchemaReport = { access: boolean | 'unknown'; tags: boolean | 'unknown'; attend: boolean | 'unknown' }
export type CheckedEventTable = EventTable & { checkSchema(): Promise<EventSchemaReport> }

export const ACCESS_COLUMNS_MISSING = 'Schema check: public.events has no organizer, contact, accessibility or host_kind column. ' +
  'The 20261125010000_event_access_contact proposal is withdrawn. Posts requiring these legacy fields are rejected.'
export const TAG_COLUMNS_MISSING = 'Schema check: public.events has no tags or tags_by column. ' +
  'Apply supabase/migrations/20261125020000_event_tags.sql after approval. Tagged posts are rejected.'
export const ATTEND_COLUMN_MISSING = 'Schema check: public.events has no attend column. ' +
  'Apply supabase/proposals/20261126000000_event_attend_REVIEW_ONLY.sql. Drop-in posts are rejected until the migration is approved and applied.'

type SchemaCapabilities = { access: boolean; tags: boolean; attend: boolean }
const allColumns = (): SchemaCapabilities => ({ access: true, tags: true, attend: true })
const unknownSchema = (): EventSchemaReport => ({ access: 'unknown', tags: 'unknown', attend: 'unknown' })
const READ_SCHEMA_TTL_MS = 60_000

function eventColumns(schema: SchemaCapabilities): string {
  return EVENT_COLUMNS + (schema.access ? ACCESS_COLUMNS : '') + (schema.tags ? TAG_COLUMNS : '') +
    (schema.attend ? ATTEND_COLUMNS : '')
}

// Only reads may retry missing-column errors. The projection is local to this
// operation, so overlapping requests cannot change another request's columns.
async function readWithSchema<T>(
  attempt: (columns: string) => PromiseLike<{ data: T; error: PostgrestLikeError }>,
  initial: SchemaCapabilities,
): Promise<{ data: T; schema: SchemaCapabilities }> {
  const schema = { ...initial }
  for (;;) {
    const { data, error } = await attempt(eventColumns(schema))
    if (!error) return { data, schema }
    if (schema.access && isMissingAccessColumn(error)) schema.access = false
    else if (schema.tags && isMissingTagsColumn(error)) schema.tags = false
    else if (schema.attend && isMissingAttendColumn(error)) schema.attend = false
    else throw error
  }
}

function requireWritableSchema(row: NewEventRow, schema: SchemaCapabilities): void {
  // toEventRow omits unset optional fields, empty tags and set-time attendance.
  // A caller that supplies an optional column must have a schema that stores it.
  if (!schema.access && [row.organizer, row.contact, row.accessibility, row.host_kind].some(value => value !== undefined)) {
    throw new Error('Event access fields are not supported by the current database schema.')
  }
  if (!schema.tags && (row.tags !== undefined || row.tags_by !== undefined)) {
    throw new Error('Event tags are not supported by the current database schema.')
  }
  if (!schema.attend && row.attend !== undefined) {
    throw new Error('Event attendance mode is not supported by the current database schema.')
  }
}

export function createSupabaseEventTable(client: SupabaseClient, warn: (message: string) => void = message => console.warn(message)): CheckedEventTable {
  const events = () => client.from('events')
  // This cache is only a read projection hint. Writes always require a fresh
  // successful probe, including when all optional groups were previously absent.
  let cached: { schema: SchemaCapabilities; checkedAt: number } | null = null
  let pendingProbe: Promise<SchemaCapabilities | null> | null = null
  const warned = new Set<keyof SchemaCapabilities>()
  const warnings = { access: ACCESS_COLUMNS_MISSING, tags: TAG_COLUMNS_MISSING, attend: ATTEND_COLUMN_MISSING }

  function remember(schema: SchemaCapabilities) {
    cached = { schema, checkedAt: Date.now() }
    for (const group of ['access', 'tags', 'attend'] as const) {
      if (schema[group]) warned.delete(group)
      else if (!warned.has(group)) {
        warned.add(group)
        warn(warnings[group])
      }
    }
  }

  async function probeSchema(): Promise<SchemaCapabilities | null> {
    try {
      const { data, schema } = await readWithSchema(columns => events().select(columns).limit(1), allColumns())
      if (!Array.isArray(data)) throw new Error('Invalid event schema probe response.')
      remember(schema)
      return schema
    } catch {
      // A failed final base-table read invalidates the entire probe.
      cached = null
      return null
    }
  }

  function freshSchema(): Promise<SchemaCapabilities | null> {
    pendingProbe ??= probeSchema().finally(() => { pendingProbe = null })
    return pendingProbe
  }

  async function read<T>(attempt: (columns: string) => PromiseLike<{ data: T; error: PostgrestLikeError }>): Promise<T> {
    const previous = cached
    const fresh = previous !== null && Date.now() - previous.checkedAt < READ_SCHEMA_TTL_MS
    const initial = fresh && previous ? previous.schema : allColumns()
    const { data, schema } = await readWithSchema(attempt, initial)
    // A read started before a newer probe must not overwrite that probe.
    // Reading with an old negative projection must not extend its lifetime.
    if (!pendingProbe && cached === previous && (!fresh ||
      schema.access !== initial.access || schema.tags !== initial.tags || schema.attend !== initial.attend)) {
      remember(schema)
    }
    return data
  }

  return {
    async checkSchema() {
      const schema = await freshSchema()
      return schema ? { ...schema } : unknownSchema()
    },
    async insert(row) {
      const schema = await freshSchema()
      if (!schema) throw new Error('Could not verify the event database schema.')
      requireWritableSchema(row, schema)
      // Send the original payload exactly once. Even a missing-column write
      // error is not a reason to retry with a reduced payload.
      const { data, error } = await events().insert(row).select(eventColumns(schema)).single()
      if (error) throw error
      return data as unknown as EventRow
    },
    // Shared key editing stays unavailable: never call a post-hoc key claim RPC, even if present.
    // Owner editing below runs with the signed-in user's token. Postgres decides ownership:
    // supabase/proposals/20261130000000_event_owner_edit_delete_REVIEW_ONLY.sql.
    async updateOwned(id, changes) {
      const schema = await freshSchema()
      if (!schema) throw new Error('Could not verify the event database schema.')
      const { data, error } = await events().update(changes).eq('id', id).select(eventColumns(schema)).maybeSingle()
      if (error) throw error
      return ((data as unknown) as EventRow | null) ?? null
    },
    async deleteOwned(id) {
      const { data, error } = await events().delete().eq('id', id).select('id')
      if (error) throw error
      return Array.isArray(data) && data.length === 1
    },
    async selectOwnedIds() {
      const { data, error } = await client.rpc('sidequest_my_event_ids')
      if (error) throw error
      return Array.isArray(data) ? data.filter((value): value is string => typeof value === 'string') : []
    },
    async selectFromDate(date) {
      const data = await read(columns => events().select(columns).gte('event_date', date)
        .order('event_date').order('start_time').order('id'))
      return ((data ?? []) as unknown) as EventRow[]
    },
    async selectById(id) {
      const data = await read(columns => events().select(columns).eq('id', id).maybeSingle())
      return ((data as unknown) as EventRow | null) ?? null
    },
  }
}

// Build the shared catalog from app/.env.local (see app/.env.example).
// Returns null when the variables are missing, so callers can show an honest
// "catalog not configured" state rather than silently using fake data.
type EventClientOptions = { accessToken?: string; fetchImpl?: typeof fetch }
function eventClientFromEnv(env: Readonly<Record<string, unknown>>, options: EventClientOptions = {}): SupabaseClient | null {
  const read = (name: string) => (typeof env[name] === 'string' ? (env[name] as string).trim() : '')
  const url = read('SUPABASE_URL')
  const key = read('SUPABASE_PUBLISHABLE_KEY')
  if (!url || !key) return null
  let legacyAnon = false
  try { legacyAnon = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString('utf8')).role === 'anon' } catch { /* not a legacy JWT */ }
  if (!key.startsWith('sb_publishable_') && !legacyAnon) {
    throw new Error('Configure a publishable or legacy anonymous Supabase key. Privileged keys are not supported.')
  }
  // Public reads use the publishable key. Verified writes get a fresh client carrying
  // only the initiating user's token; no session is persisted or refreshed here.
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      ...(options.accessToken ? { headers: { Authorization: `Bearer ${options.accessToken}` } } : {}),
      fetch: (input, init) => (options.fetchImpl ?? fetch)(input, { ...init, signal: AbortSignal.any([...(init?.signal ? [init.signal] : []), AbortSignal.timeout(15_000)]) }),
    },
  })
}

/** The same publishable-key client, for other server adapters that read or write as a caller (eventReports). */
export const supabaseClientFromEnv = eventClientFromEnv

export function createSupabaseEventCatalogFromEnv(
  env: Readonly<Record<string, unknown>> = {}, options: EventClientOptions = {},
): EventCatalogPort | null {
  const client = eventClientFromEnv(env, options)
  return client ? createEventCatalog(createSupabaseEventTable(client)) : null
}

/** The server's own catalog: same as above, plus a one-time schema check logged at startup. */
export function createCheckedSupabaseEventCatalogFromEnv(
  env: Readonly<Record<string, unknown>> = {},
  warn: (message: string) => void = message => console.warn(message),
): EventCatalogPort | null {
  const client = eventClientFromEnv(env)
  if (!client) return null
  const table = createSupabaseEventTable(client, warn)
  void table.checkSchema().then(report => {
    if (report.access === 'unknown' || report.tags === 'unknown' || report.attend === 'unknown') warn('Schema check: public.events could not be read at startup. Posting will recheck the schema before writing.')
  })
  return createEventCatalog(table)
}
