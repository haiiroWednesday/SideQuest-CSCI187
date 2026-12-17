// VIEW: a plan opened from My Schedule, as the same flippable card Discover opens (Dec 5: a friend testing on a
// phone tapped a plan on the week and got nothing, and the schedule's own panel had no place, map or Walk there).
// The front is the shared ticket and the back is Discover's details, so a plan looks the same wherever it opens.
import { useEffect, useState } from 'react'
import { FlipCard, type Box } from './FlipCard'
import { EventStub } from './DiscoverView'
import { EventDetailContent, type SelectedDetailState } from './EventDetailContent'
import { usePhoneViewport } from './useMobileDetailFocus'
import type { StubModel } from '../controller/presentScreens'
import { Bookmark } from './Marks'

export function PlanCard({ stub, detail, from, onClosed, onRetry, onPlan, onRemove, planningBlocked, notes = null }: {
  stub: StubModel
  /** What My Schedule knows that Discover does not: the overlap sentence and when to drop in. */
  notes?: { overlap?: string | null; visit?: string | null } | null
  detail: SelectedDetailState | null
  /** Where the tapped plan sits on screen, so the card grows out of it. */
  from: Box | null
  onClosed: () => void
  onRetry: () => void
  onPlan: (id: string) => void
  onRemove: (id: string) => void
  planningBlocked: boolean
}) {
  const phone = usePhoneViewport()
  const [closing, setClosing] = useState(false)
  const close = () => setClosing(true)
  // Escape, or a tap on the dimmed page around the card, closes it, as in Discover.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setClosing(true) } }
    const onTap = (e: MouseEvent) => { if ((e.target as Element | null)?.classList?.contains('sq-lift-scrim')) setClosing(true) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', onTap)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('click', onTap) }
  }, [])
  return (
    <FlipCard key={stub.id} mode="lift" from={from} phone={phone} closing={closing} onClosed={onClosed}
      front={<EventStub stub={stub}>{stub.planned && <span className="sq-planned-mark"><Bookmark label="In My Schedule" /></span>}{notes?.overlap && <span className="sq-pill sq-pill-overlap">{notes.overlap}</span>}{notes?.visit && <span className="sq-pill sq-pill-fit sq-pill-visit">{notes.visit}</span>}</EventStub>}>
      <EventDetailContent previewWhileChecking extras={notes?.overlap || notes?.visit ? <>{notes?.overlap && <span className="sq-pill sq-pill-overlap">{notes.overlap}</span>}{notes?.visit && <span className="sq-pill sq-pill-fit sq-pill-visit">{notes.visit}</span>}</> : undefined} selected={stub} verified={detail} onRetryDetail={onRetry} planningBlocked={planningBlocked} onClose={close}
        onPlan={onPlan} onRemove={id => { onRemove(id); close() }} />
    </FlipCard>
  )
}
