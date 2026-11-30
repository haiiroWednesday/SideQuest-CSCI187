// VIEW: compose the post editor and catalog list without behavior flags.
// Posting validation and storage operations remain behind Controller ports.
import { RoseBird } from './RoseBird'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  postEvent, editEvent, deleteEvent, draftFromEvent, postingDraftErrors, initialCampusWindow,
  type CampusEvent, type CatalogFieldErrors, type ConnectedCatalog, type EventDraft,
} from '../controller/postEvent'
import { keepPostDraft, readPostDraft } from '../controller/postDrafts'
import { PostedEventsList } from './PostedEventsList'
import { PostEventFields } from './PostEventFields'

type Props = { connection: ConnectedCatalog; now?: () => Date; onPosted?: (event: CampusEvent) => void
  /** The page opens the posted event itself, so the form shows no success line. */
  openOnPost?: boolean
  /** Edit mode: the form starts from this event and saves changes to it instead of posting. */
  editing?: { event: CampusEvent; onSaved: (event: CampusEvent) => void; onDeleted?: (event: CampusEvent) => void } }

// Full posting view: compose an editor, a connection notice, and the catalog list.
export function PostEventForm({ connection, now, onPosted }: Props) {
  const [revision, setRevision] = useState(0)
  const handlePosted = (event: CampusEvent) => {
    setRevision(current => current + 1)
    onPosted?.(event)
  }
  return (
    <>
      {!connection.shared && <p className="storage-alert" data-testid="catalog-not-shared">
        Shared catalog not connected. Posts are saved in this browser only, and other people can't see them.
      </p>}
      <PostEventEditor connection={connection} now={now} onPosted={handlePosted} />
      <PostedEventsList catalog={connection.catalog} shared={connection.shared} revision={revision} />
    </>
  )
}

// Embedded editor: the surrounding page already presents source status and its event list.
export function EmbeddedPostEventForm(props: Props) {
  return <PostEventEditor {...props} />
}

/** The same form, filled in with an event this browser posted, saving changes to it. */
export function EditEventForm({ connection, now, event, onSaved, onDeleted }: { connection: ConnectedCatalog; now?: () => Date; event: CampusEvent; onSaved: (event: CampusEvent) => void; onDeleted?: (event: CampusEvent) => void }) {
  const [asking, setAsking] = useState(false)
  const canDelete = Boolean(onDeleted && connection.catalog.deleteOwn)
  // M1 (Nov 30): while asking, the question and two brushes take Save's place, so only one choice is on screen.
  return <div className={asking ? 'sq-edit-asking' : undefined}>
    <PostEventEditor connection={connection} now={now} editing={{ event, onSaved, onDeleted }} />
    {canDelete && <DeleteOwnEvent connection={connection} event={event} onDeleted={onDeleted!} asking={asking} setAsking={setAsking} />}
  </div>
}

/** Delete: a red pen-line link at rest; asking names the event once, with Delete event and Keep it as brushes. */
function DeleteOwnEvent({ connection, event, onDeleted, asking, setAsking }: { connection: ConnectedCatalog; event: CampusEvent; onDeleted: (event: CampusEvent) => void; asking: boolean; setAsking: (asking: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const askRef = useRef<HTMLButtonElement>(null)
  const wasAsking = useRef(false)
  useEffect(() => {
    if (asking) { confirmRef.current?.focus(); confirmRef.current?.scrollIntoView?.({ block: 'center' }) }
    else if (wasAsking.current) askRef.current?.focus()
    wasAsking.current = asking
  }, [asking])
  async function remove() {
    if (busy) return
    setBusy(true); setError(null)
    const result = await deleteEvent(connection.catalog, event.id)
    setBusy(false)
    if (result.status === 'deleted') { onDeleted(event); return }
    setError(result.error)
  }
  return (
    <div className="sq-delete-own">
      {!asking ? (
        <button ref={askRef} type="button" className="sq-delete-ask" onClick={() => { setAsking(true); setError(null) }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
          <span>Delete this event</span>
        </button>
      ) : (
        <div className="sq-delete-confirm" role="group" aria-labelledby="sq-delete-q">
          <p id="sq-delete-q">Delete <strong>{event.title}</strong>? Students won't see it anymore.</p>
          <button ref={confirmRef} type="button" className="sq-delete-yes" disabled={busy} onClick={() => { void remove() }}>{busy ? 'Deleting…' : 'Delete event'}</button>
          <button type="button" className="sq-delete-no" disabled={busy} onClick={() => setAsking(false)}>Keep it</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}

function PostEventEditor({ connection, now = () => new Date(), onPosted, openOnPost = false, editing }: Props) {
  const { catalog, shared } = connection
  // An edit starts from the event, never from an unfinished post.
  const [restored] = useState(() => editing ? null : readPostDraft(connection))
  const [draft, setDraft] = useState<EventDraft>(() => editing ? draftFromEvent(editing.event) : ({
    title: '', hostName: '', description: '', location: '', ...initialCampusWindow(now()),
    ...(restored ?? {}),
  }))
  // An unfinished post survives switching tabs (kept in memory by the controller).
  useEffect(() => { if (!editing) keepPostDraft(connection, draft) }, [connection, draft, editing])
  // After a failed submit, move focus to the first field that needs fixing,
  // so a keyboard user lands on it instead of on whatever comes next.
  const formArea = useRef<HTMLDivElement>(null)
  const [invalidSubmit, setInvalidSubmit] = useState(0)
  useEffect(() => {
    if (!invalidSubmit) return
    const first = formArea.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (!first) return
    first.focus({ preventScroll: true })
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    first.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  }, [invalidSubmit])
  const [fieldErrors, setFieldErrors] = useState<CatalogFieldErrors>({})
  const [validatedFields, setValidatedFields] = useState<Partial<Record<keyof EventDraft, boolean>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [posts, setPosts] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const update = (field: keyof EventDraft, value: string) => {
    const nextDraft = { ...draft, [field]: value }
    setDraft(nextDraft)
    const errors = postingDraftErrors(nextDraft, now())
    setFieldErrors(previous => {
      const nextErrors = { ...previous }
      for (const checkedField of Object.keys({ ...validatedFields, ...previous }) as (keyof EventDraft)[]) {
        if (validatedFields[checkedField] || previous[checkedField]) nextErrors[checkedField] = errors[checkedField]
      }
      return nextErrors
    })
    setFormError(null)
  }

  const validateOnBlur = (field: keyof EventDraft) => {
    setValidatedFields(previous => ({ ...previous, [field]: true }))
    const errors = postingDraftErrors(draft, now())
    setFieldErrors(previous => ({ ...previous, [field]: errors[field] }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return // prevents double posts from a double click
    setSubmitting(true)
    setNotice(null)
    setFormError(null)
    const result = editing ? await editEvent(catalog, editing.event.id, draft, { now: now() }) : await postEvent(catalog, draft, { now: now(), shared })
    setSubmitting(false)
    if (result.status === 'invalid') {
      setFieldErrors(result.fieldErrors)
      setValidatedFields({ title: true, hostName: true, description: true, location: true, date: true, start: true, end: true })
      setFormError(result.error)
      setInvalidSubmit(count => count + 1)
      return
    }
    if (result.status === 'failed') {
      // Keep everything the user typed so they can retry.
      setFormError(result.error)
      return
    }
    setFieldErrors({})
    setValidatedFields({})
    if (result.status === 'saved') { editing?.onSaved(result.event); return }
    if (!openOnPost) { setNotice(result.message); setPosts(n => n + 1) }
    // Keep host name, date and times to make posting a similar event quicker.
    setDraft(current => ({ ...current, title: '', description: '', location: '', tags: [] }))
    onPosted?.(result.event)
  }

  return (
    <div ref={formArea} className="sq-post-editor">
      {restored && !notice && <p className="sq-draft-note" role="status">Your unfinished post is still here.</p>}
      <PostEventFields submitLabel={editing ? 'Save changes' : undefined} draft={draft} fieldErrors={fieldErrors} submitting={submitting} now={now} onSubmit={handleSubmit} onChange={update} onBlur={validateOnBlur}
        onTags={tags => setDraft(current => ({ ...current, tags }))} />
      {formError && <p className="error" role="alert">{formError}</p>}
      {notice && <div className="sq-post-done"><RoseBird key={notice + posts} act="dart" /><p className="success" role="status">{notice}</p></div>}
    </div>
  )
}
