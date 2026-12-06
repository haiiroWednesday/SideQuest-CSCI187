// VIEW: the week of busy and free time.
// The day leaves head seven columns. The open day is wide and editable: drag on empty time to add busy
// time, drag a window to move it, drag its top or bottom edge to stretch it. Other days open with a tap.
// Busy time you add is stone, busy time from Google Calendar is Google blue. My Schedule plans carry their name
// and their category's colour, the same colours as Discover (Nov 30: plans need words, and
// not all white). Overlapping plans are laid out like Google Calendar's. A tap on a plan still brings it to the
// front with its full title and time; plans are walls, so they never move.
// A busy window shows a small × when the pointer rests on it, or after a tap on a phone (Dec 1 playtest: the
// only way to remove one was the list under the week). Dragging never removes anything, and the removal
// is announced with Undo, so a stray click costs one tap.
// The grid is pointer-only and hidden from screen readers; the typed times and lists beside it do the
// same jobs by keyboard. The controller owns the five-minute steps; this view only reports cells.
import { useRef, useState } from 'react'
import { CELL, CELLS, DAY_START, NIGHT_CELLS, TAP_CELLS, span, type MarkModel, type MarkRun, type WeekDay } from '../controller/freeMarks'
import { weekPlanLayout, type PlanBox } from '../controller/weekPlanLayout'
import { categoryStyle } from './categoryColors'
import { usePhoneViewport } from './useMobileDetailFocus'
import './week.css'

type Reshape = (from: { first: number; last: number } | null, first: number, last: number) => void
type Remove = (run: { first: number; last: number }) => void
type Drag = { kind: 'new' | 'move' | 'start' | 'end'; from: MarkRun | null; anchor: number; originY: number; grab: number; first: number; last: number; lo: number; hi: number; moved: boolean }

const EDGE_PX = 9
const NEW_DRAG_PX = 4
// The rows on screen. The day is all 24 hours, and the night before 7am is folded away until it is asked for
// or something sits in it, so a phone still shows a whole waking day without scrolling. One week is drawn at a
// time, so the fold is kept here and set as the week renders.
const view = { first: NIGHT_CELLS }
const rows = () => CELLS - view.first
const shownHours = () => (rows() * CELL) / 60
const pct = (i: number) => ((i - view.first) / rows()) * 100
const hourLabel = (h: number) => (h % 24 === 0 ? '12am' : h === 12 ? '12pm' : h < 12 ? `${h}am` : `${h - 12}pm`)
const duration = (cells: number) => {
  const m = Math.round(cells * CELL), h = Math.floor(m / 60), r = m % 60
  return `${h ? `${h} hr` : ''}${h && r ? ' ' : ''}${r ? `${r} min` : ''}`
}

export function WeekBusy({ model, onDate, onReshape, onRemove, onUnplan, onOpenPlan, freeMode }: {
  model: MarkModel
  onDate: (date: string) => void
  onReshape: Reshape
  /** Removes one busy window you added (the page offers Undo). */
  onRemove?: Remove
  /** Removes a plan from My Schedule (the page offers Undo). */
  onUnplan?: (id: string) => void
  /** Dec 5: a tap on a plan opens its card (time, place, map, Walk there), as it does in Discover. */
  onOpenPlan?: (id: string, from: Element) => void
  freeMode: boolean
}) {
  const phone = usePhoneViewport()
  const open = model.week.findIndex(d => d.selected)
  // Anything before 7am (a plan, busy time, a Google event) opens the night by itself.
  const [night, setNight] = useState(false)
  const early = model.week.some(d => [...d.mine, ...d.google, ...d.plans].some(r => r.first < NIGHT_CELLS))
  view.first = night || early ? 0 : NIGHT_CELLS
  // On a phone every closed day keeps a 50px leaf (44px or more on screen under the phone zoom, an easy tap)
  // and the open day takes the rest. The hours move inside the open day there, so it keeps its width.
  const columns = phone
    ? model.week.map((_, i) => (i === open ? 'minmax(0, 1fr)' : 'var(--sq-week-closed, 50px)')).join(' ')
    : `34px repeat(${model.week.length}, minmax(0, 1fr))`
  return (
    <div className={'sq-week' + (freeMode ? ' sq-week-freemode' : '') + (phone ? ' sq-week-phone' : '')} style={{ '--sq-week-cols': columns, '--sq-week-hours': shownHours() } as React.CSSProperties}>
      <div className="sq-days sq-week-leaves" role="group" aria-label="Day">
        {model.days.map(d => (
          <button key={d.date} type="button" className="sq-dayleaf" aria-pressed={d.selected} data-today={d.today || undefined}
            onClick={() => onDate(d.date)}>
            <span className="sq-dayleaf-dow">{d.dow}</span>
            <span className="sq-dayleaf-num">{d.day}</span>
            <span className="sq-visually-hidden">{d.month}{d.marked ? (freeMode ? ', has free time' : ', has busy time') : ''}</span>
            {d.marked > 0 && <i className="sq-dayleaf-dab" aria-hidden="true" />}
          </button>
        ))}
      </div>
      {/* A drawn chart: a long name is clipped where its block ends, as in Google Calendar (a tap brings the block
          forward in full, and every plan is named in the timeline under it), so the cut-off-text checks leave it alone. */}
      <div className="sq-week-grid" aria-hidden="true" data-polish-ok>
        {!phone && <Hours />}
        {model.week.map(day => day.selected
          ? <OpenDay key={day.date} day={day} model={model} onReshape={onReshape} onRemove={onRemove} onUnplan={onUnplan} onOpenPlan={onOpenPlan} freeMode={freeMode} wide hours={phone} />
          : <ClosedDay key={day.date} day={day} onOpen={() => onDate(day.date)} freeMode={freeMode} labels={!phone} />)}
      </div>
      {!early && <button type="button" className="sq-text-button sq-week-nightbtn" aria-pressed={night} onClick={() => setNight(on => !on)}>
        {night ? 'Hide midnight to 7am' : 'Show midnight to 7am'}
      </button>}
    </div>
  )
}

function Hours() {
  const firstHour = (DAY_START + view.first * CELL) / 60, hours = shownHours()
  return (
    <div className="sq-week-hours">
      {Array.from({ length: 13 }, (_, k) => 2 * k).filter(h => h > firstHour && h < firstHour + hours)
        .map(h => <span key={h} style={{ top: ((h - firstHour) / hours) * 100 + '%' }}>{hourLabel(h)}</span>)}
    </div>
  )
}

function Lines() {
  const hours = shownHours()
  return <>{Array.from({ length: hours - 1 }, (_, k) => <i key={k} className="sq-wk-line" style={{ top: ((k + 1) / hours) * 100 + '%' }} />)}</>
}
const at = (first: number, last: number): React.CSSProperties => ({ top: pct(first) + '%', height: `calc(${pct(last + 1) - pct(first)}% - 2px)` })

// Where each plan sits when plans overlap is the controller's (Google Calendar's way, Nov 30). This turns its
// fractions of the day's width into CSS, past the hours inset on a phone.
function box(b: PlanBox, front: boolean): React.CSSProperties {
  if (front) return { left: 'calc(var(--wk-inset, 0px) + 1px)', right: '1px' }
  const span = '(100% - var(--wk-inset, 0px))'
  return { left: `calc(var(--wk-inset, 0px) + ${span} * ${b.left.toFixed(4)} + 1px)`, width: `calc(${span} * ${b.width.toFixed(4)} - 2px)`, right: 'auto' }
}

function Blocks({ day, hidden, freeMode, labels, front = null, picked = -1, onRemove, onUnplan }: { day: WeekDay; hidden: number; freeMode: boolean; labels: boolean; front?: string | null; picked?: number; onRemove?: Remove; onUnplan?: (id: string) => void }) {
  return <>
    {view.first === 0 && <i className="sq-wk-night" style={{ height: pct(NIGHT_CELLS) + '%' }} />}
    {day.past > view.first && <i className="sq-wk-past" style={{ height: pct(day.past) + '%' }} />}
    {weekPlanLayout(day.plans).map(b => {
      const p = b.plan, up = front === p.id
      const size = b.clear < 6 ? ' sq-wk-short' : b.clear >= 15 ? ' sq-wk-roomy' : ''
      return (
        <span key={p.id} data-plan={p.id} data-cat={p.category} title={p.label ? `${p.title} · ${p.label}` : p.title} className={'sq-wk-plan' + (up ? ' sq-wk-front' : '') + size + (b.width < 0.45 ? ' sq-wk-thin' : '') + (p.assumed ? ' sq-wk-tail' : '')}
          style={{ ...at(p.first, p.last), ...categoryStyle(p.category), ...box(b, up), zIndex: up ? 60 : 1 + b.layer, '--h': (b.clear * CELL) / 60 } as React.CSSProperties}>
          <b>{p.title}</b><small>{p.label}</small>
          {/* Dec 2 playtest: Remove was hard to find. A plan tapped to the front gets the same × as busy time. */}
          {up && onUnplan && (
            <button type="button" className="sq-wk-x" title={`Remove ${p.title} from My Schedule`} tabIndex={-1}
              onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onUnplan(p.id) }}>×</button>
          )}
        </span>
      )
    })}
    {day.mine.filter(r => r.first !== hidden).map(r => {
      // Dec 2: busy time brought in from Google is drawn once, in Google blue, so its label and × stay reachable.
      const fromGoogle = day.google.some(g => g.first <= r.first && g.last >= r.last)
      return (
      <span key={'m' + r.first} className={'sq-wk-busy' + (fromGoogle ? ' sq-wk-busy-g' : '') + (freeMode ? ' sq-wk-busy-free' : '') + (picked === r.first ? ' sq-wk-picked' : '')} style={at(r.first, r.last)}>
        {labels && r.last - r.first >= 7 && <small>{r.label}</small>}
        {/* Dec 2: a tap or a resting mouse shows the time, however short the window, so nobody drags to find it. */}
        {picked === r.first && <span className="sq-wk-tag">{fromGoogle ? 'Google · ' : 'Busy '}{r.label}</span>}
        {onRemove && picked === r.first && (
          <button type="button" className="sq-wk-x" title={`Remove busy ${r.label}`} tabIndex={-1}
            onPointerDown={e => e.stopPropagation()} onClick={() => onRemove({ first: r.first, last: r.last })}>×</button>
        )}
      </span>
      )
    })}
    {day.google.filter(r => { const m = day.mine.find(x => x.first === hidden); return !m || r.last < m.first || r.first > m.last })
      .filter(r => !day.mine.some(m => r.first <= m.first && r.last >= m.last)).map(r => (
      <span key={'g' + r.first} className="sq-wk-google" style={at(r.first, r.last)}>
        {labels && r.last - r.first >= 7 && <small>{r.label}</small>}
      </span>
    ))}
    {/* "3 hr free" is written on the open day only. On the other days the gold says it. */}
    {labels && day.selected && !freeMode && day.free.filter(r => r.last - r.first + 1 >= 12).map(r => (
      <span key={'f' + r.first} className="sq-wk-freelabel" style={{ top: `calc(${pct(r.first)}% + 6px)` }}>{duration(r.last - r.first + 1)} free</span>
    ))}
  </>
}

function ClosedDay({ day, onOpen, freeMode, labels }: { day: WeekDay; onOpen: () => void; freeMode: boolean; labels: boolean }) {
  return (
    <div className="sq-wk-col" onClick={onOpen}>
      <Lines />
      <Blocks day={day} hidden={-1} freeMode={freeMode} labels={labels} />
    </div>
  )
}

function OpenDay({ day, model, onReshape, onRemove, onUnplan, onOpenPlan, freeMode, wide, hours = false }: { day: WeekDay; model: MarkModel; onReshape: Reshape; onRemove?: Remove; onUnplan?: (id: string) => void; onOpenPlan?: (id: string, from: Element) => void; freeMode: boolean; wide: boolean; hours?: boolean }) {
  const col = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [front, setFront] = useState<string | null>(null)
  // The busy window showing its ×: the one under a resting mouse, or the one last tapped.
  const [picked, setPicked] = useState(-1)
  const runAt = (y: number) => model.mine.find(r => { const c = cellAt(y); return c >= r.first && c <= r.last })
  const cellAt = (y: number) => { const r = col.current!.getBoundingClientRect(); return Math.max(view.first, Math.min(CELLS - 1, view.first + Math.floor(((y - r.top) / r.height) * rows()))) }
  const yOf = (i: number) => { const r = col.current!.getBoundingClientRect(); return r.top + ((i - view.first) / rows()) * r.height }

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const c = cellAt(e.clientY), state = model.cells[c]?.state
    const run = model.mine.find(r => c >= r.first && c <= r.last)
    // A tap on a plan brings it to the front with its ×, and opens its card when the week offers one (Dec 5).
    const planEl = (e.target as HTMLElement).closest<HTMLElement>('[data-plan]'), plan = planEl?.dataset.plan
    if (plan) {
      if (onOpenPlan) { setFront(plan); onOpenPlan(plan, planEl!) } else setFront(f => (f === plan ? null : plan))
      return
    }
    setFront(null)
    if (!run) setPicked(-1)
    // My Schedule plans and the past are walls: busy time stops at them and never slides under.
    const free = (i: number) => i >= 0 && i < CELLS && model.cells[i].state !== 'busy' && model.cells[i].state !== 'past'
    let lo = c, hi = c
    while (free(lo - 1)) lo--
    while (free(hi + 1)) hi++
    let d: Drag | null = null
    if (run) {
      const top = yOf(run.first), bottom = yOf(run.last + 1)
      const kind = e.clientY - top < EDGE_PX ? 'start' : bottom - e.clientY < EDGE_PX ? 'end' : 'move'
      d = { kind, from: run, anchor: c, originY: e.clientY, grab: c - run.first, first: run.first, last: run.last, lo, hi, moved: false }
    } else if (state === 'busy') return
    else if (state === 'past') return
    else d = { kind: 'new', from: null, anchor: c, originY: e.clientY, grab: 0, first: c, last: c, lo, hi, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag(d)
  }
  const move = (e: React.PointerEvent) => {
    if (!drag) {
      if (e.pointerType === 'mouse' && !freeMode) { const over = runAt(e.clientY)?.first ?? -1; if (over !== picked) setPicked(over) }
      return
    }
    // Ignore tiny movement from a tap on empty time. A busy-time write requires a deliberate drag.
    if (drag.kind === 'new' && !freeMode && !drag.moved && Math.abs(e.clientY - drag.originY) < NEW_DRAG_PX) return
    const c = Math.max(drag.lo, Math.min(drag.hi, cellAt(e.clientY)))
    let { first, last } = drag
    if (drag.kind === 'new') { first = Math.min(drag.anchor, c); last = Math.max(drag.anchor, c) }
    else if (drag.kind === 'move' && drag.from) { const len = drag.from.last - drag.from.first; first = Math.max(drag.lo, Math.min(drag.hi - len, c - drag.grab)); last = first + len }
    else if (drag.kind === 'start' && drag.from) { first = Math.min(c, drag.from.last); last = drag.from.last }
    else if (drag.kind === 'end' && drag.from) { first = drag.from.first; last = Math.max(c, drag.from.first) }
    if (first !== drag.first || last !== drag.last || c !== drag.anchor) setDrag({ ...drag, first, last, moved: drag.moved || c !== drag.anchor })
  }
  const up = () => {
    if (!drag) return
    const d = drag; setDrag(null)
    if (d.kind === 'new') {
      // P03 usability test: clicking blank space must not create an hour of busy time.
      if (d.moved && (freeMode || d.first !== d.last)) onReshape(null, d.first, d.last)
      else if (freeMode) onReshape(null, d.first, Math.min(d.hi, d.first + TAP_CELLS - 1))
    }
    else if (d.moved && d.from) { onReshape({ first: d.from.first, last: d.from.last }, d.first, d.last); setPicked(-1) }
    // A tap without a drag picks the window, so its × shows.
    else if (d.from && !freeMode) setPicked(d.from.first)
  }
  const hidden = drag?.from ? drag.from.first : -1
  return (
    <div ref={col} className={'sq-wk-col sq-wk-open' + (drag ? ' sq-wk-dragging sq-wk-' + drag.kind : '')}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}
      onPointerLeave={e => { if (!drag && e.pointerType === 'mouse') setPicked(-1) }}>
      <Lines />
      {hours && <Hours />}
      <Blocks day={day} hidden={hidden} freeMode={freeMode} labels={wide} front={front} picked={drag ? -1 : picked} onRemove={onRemove} onUnplan={onUnplan} />
      {drag && <span className={'sq-wk-busy sq-wk-ghost' + (freeMode ? ' sq-wk-busy-free' : '')} style={at(drag.first, drag.last)}>
        <small>{span(DAY_START + drag.first * CELL, DAY_START + (drag.last + 1) * CELL)}</small>
      </span>}
    </div>
  )
}
