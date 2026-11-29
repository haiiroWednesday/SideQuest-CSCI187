// VIEW: compose the post editor and catalog list without behavior flags.
// Posting validation and storage operations remain behind Controller ports.
import { RoseBird } from './RoseBird'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  postEvent, editEvent, draftFromEvent, postingDraftErrors, initialCampusWindow,
  type CampusEvent, type CatalogFieldErrors, type ConnectedCatalog, type EventDraft,
} from '../controller/postEvent'
import { keepPostDraft, readPostDraft } from '../controller/postDrafts'
import { PostedEventsList } from './PostedEventsList'
import { PostEventFields } from './PostEventFields'

type Props = { connection: ConnectedCatalog; now?: () => Date; onPosted?: (event: CampusEvent) => void
  /** The page opens the posted event itself, so the form shows no success line. */
  openOnPost?: boolean
  /** Edit mode: the form starts from this event and saves changes to it instead of posting. */
  editing?: { event: CampusEvent; onSaved: (event: CampusEvent) => void } }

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
export function EditEventForm({ connection, now, event, onSaved }: { connection: ConnectedCatalog; now?: () => Date; event: CampusEvent; onSaved: (event: CampusEvent) => void }) {
  return <PostEventEditor connection={connection} now={now} editing={{ event, onSaved }} />
}

function PostEventEditor({ connection, now = () => new Date(), onPosted, openOnPost = false, editing }: Props) {
  const { catalog, shared } = connection
  // An edit starts from the event, never from an unfinished post.
  const [restored] = useState(() => editing ? null : readPostDraft(connection))
  const [draft, setDraft] = useState<EventDraft>(() => editing ? draftFromEvent(editing.event) : ({
    title: '', hostName: '', description: '', location: '', ...initialCampusWindow(now()),
    hostKind: 'student-org', organizer: '', contact: '', spaceConfirmed: false, ...(restored ?? {}),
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

  const confirmSpace = (confirmed: boolean) => {
    const nextDraft = { ...draft, spaceConfirmed: confirmed }
    setDraft(nextDraft)
    if (validatedFields.spaceConfirmed || fieldErrors.spaceConfirmed) {
      setFieldErrors(previous => ({ ...previous, spaceConfirmed: postingDraftErrors(nextDraft, now()).spaceConfirmed }))
    }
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
      setValidatedFields({ title: true, hostName: true, description: true, location: true, date: true, start: true, end: true, organizer: true, contact: true, spaceConfirmed: true })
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
    // Keep host name, organizer, contact, date and times to make posting a similar event quicker.
    // The room or space has to be confirmed again for the next event.
    setDraft(current => ({ ...current, title: '', description: '', location: '', tags: [], spaceConfirmed: false }))
    onPosted?.(result.event)
  }

  return (
    <div ref={formArea} className="sq-post-editor">
      {restored && !notice && <p className="sq-draft-note" role="status">Your unfinished post is still here.</p>}
      <PostEventFields submitLabel={editing ? 'Save changes' : undefined} draft={draft} fieldErrors={fieldErrors} submitting={submitting} now={now} onSubmit={handleSubmit} onChange={update} onBlur={validateOnBlur}
        onConfirmSpace={confirmSpace}
        onTags={tags => setDraft(current => ({ ...current, tags }))} />
      {formError && <p className="error" role="alert">{formError}</p>}
      {notice && <div className="sq-post-done"><RoseBird key={notice + posts} act="dart" /><p className="success" role="status">{notice}</p></div>}
    </div>
  )
}
