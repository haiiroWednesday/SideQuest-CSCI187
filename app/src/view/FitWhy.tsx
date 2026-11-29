// VIEW: "why it fits" inside an opened ticket. A strip shows the free stretch with the event on it,
// two rows say what works and what misses, and an event that almost fits offers the part you can make.
// Every word and number comes from controller/presentFitWhy.ts. This file only draws them.
import { useSyncExternalStore } from 'react'
import type { FitGo, FitWhy as FitWhyModel } from '../controller/presentFitWhy'
import type { FitMarkModel, FitPart } from '../controller/presentFitMark'
import { clearGoNote, goNoteLine, onGoNotes } from '../controller/leaveNotes'
import './fitwhy.css'

const place = (part: FitPart) => ({ left: `${part.left}%`, width: `${part.width}%` })
const Tick = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
const Cross = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>

export function FitWhy({ why, mark, onGo, disabled = false }: { why: FitWhyModel; mark: FitMarkModel; onGo?: (go: FitGo) => void; disabled?: boolean }) {
  return (
    <section className={`sq-fitwhy sq-fitwhy-${why.tone}`} aria-labelledby="sq-fitwhy-head">
      <h3 id="sq-fitwhy-head" className="sq-fitwhy-head">{why.head}</h3>
      {why.ends && mark.free && <div className="sq-fitwhy-strip" aria-hidden="true">
        <div className="sq-fitwhy-bar">
          <span className="sq-fitwhy-free" style={place(mark.free)} />
          {mark.outside.map((part, i) => <span key={i} className="sq-fitwhy-out" style={place(part)} />)}
          {mark.inside && <span className="sq-fitwhy-in" style={place(mark.inside)} />}
        </div>
        <div className="sq-fitwhy-ends" style={place(mark.free)}><span>{why.ends.from}</span><span>{why.ends.to}</span></div>
      </div>}
      <ul className="sq-fitwhy-rows">
        {why.rows.map((row, i) => (
          <li key={i} className={row.ok ? 'sq-fitwhy-yes' : 'sq-fitwhy-miss'}>
            <i>{row.ok ? <Tick /> : <Cross />}</i>
            <span><b><span className="sq-visually-hidden">{row.ok ? 'Yes: ' : 'No: '}</span>{row.text}</b>{row.source && <small>{row.source}</small>}</span>
          </li>
        ))}
      </ul>
      {why.go && onGo && <div className="sq-fitwhy-act">
        <button type="button" className="sq-fitwhy-go" disabled={disabled} onClick={() => onGo(why.go!)}>{why.go.label}<i aria-hidden="true">→</i></button>
        <small>{why.go.gets}</small>
      </div>}
    </section>
  )
}

/** On a planned ticket: the note from "Go, and leave at 6pm", with a way to drop it. */
export function GoNoteRow({ eventId }: { eventId: string }) {
  const line = useSyncExternalStore(onGoNotes, () => goNoteLine(eventId), () => null)
  if (!line) return null
  return (
    <p className="sq-fitwhy-note">
      <b>{line}</b>
      <button type="button" className="sq-fitwhy-clear" onClick={() => clearGoNote(eventId)}>Remove reminder</button>
    </p>
  )
}
