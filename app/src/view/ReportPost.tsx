// VIEW: "Report this event" on an opened student post. One quiet line until it is used; then the two
// reasons; then a thank-you. Enough reports hide the post on their own (Dec 3, Cyn: no team approving).
import { useState } from 'react'
import { REPORT_CHOICES } from '../controller/reportPost'
import type { ReportReason } from '../controller/reportPost'
import './report-post.css'

export function ReportPost({ onReport, reported = false }: { onReport: (reason: ReportReason) => Promise<string | null>; reported?: boolean }) {
  const [step, setStep] = useState<'closed' | 'choose' | 'sending' | 'sent'>(reported ? 'sent' : 'closed')
  const [error, setError] = useState<string | null>(null)
  const send = async (reason: ReportReason) => {
    setStep('sending'); setError(null)
    const problem = await onReport(reason)
    if (problem) { setError(problem); setStep('choose') } else setStep('sent')
  }
  if (step === 'sent') return <p className="sq-report-done" role="status">Reported. Thank you for looking out.</p>
  if (step === 'closed') return (
    <button type="button" className="sq-report-open" onClick={() => setStep('choose')}>Report this event</button>
  )
  return (
    <div className="sq-report" role="group" aria-label="Report this event">
      <p className="sq-report-q">What’s wrong with it?</p>
      <div className="sq-report-row">
        {REPORT_CHOICES.map(choice => (
          <button key={choice.reason} type="button" className="sq-report-choice" disabled={step === 'sending'}
            onClick={() => void send(choice.reason)}>{choice.label}</button>
        ))}
        <button type="button" className="sq-report-cancel" disabled={step === 'sending'} onClick={() => { setStep('closed'); setError(null) }}>Cancel</button>
      </div>
      {error && <p className="sq-report-error" role="alert">{error}</p>}
      <p className="sq-report-fine">Reports are private. A post enough students report is hidden.</p>
    </div>
  )
}
