import { useEffect, useState } from 'react'
import { loadUnknownEnds, presentUnknownEnds, type UnknownEndLoad, type StartWindow } from '../controller/unknownEndDiscover'
import type { DiscoverScreen } from '../controller/presentScreens'

export function UnknownEndDiscover({ screen, windows, revision, knownIds }: {
  screen: DiscoverScreen; windows?: readonly StartWindow[]; revision: number; knownIds: ReadonlySet<string>
}) {
  const [state, setState] = useState<UnknownEndLoad | null>(null)
  useEffect(() => {
    let stopped = false
    let pending: AbortController | undefined
    const refresh = () => {
      pending?.abort()
      const controller = new AbortController()
      pending = controller
      void loadUnknownEnds(controller.signal).then(value => {
        if (!stopped && !controller.signal.aborted) setState(value)
      }).catch(() => {
        if (!stopped && !controller.signal.aborted) setState({ status: 'unavailable' })
      })
    }
    refresh()
    const timer = window.setInterval(refresh, 60_000)
    return () => { stopped = true; pending?.abort(); window.clearInterval(timer) }
  }, [revision])
  if (!state || state.status === 'disabled') return null
  if (state.status !== 'ready') return <p role="status">Additional SCU listings are temporarily unavailable.</p>
  const activeWindows = screen.freeWindow?.active ? [screen.freeWindow.values] : windows
  const items = presentUnknownEnds(state.events, {
    windows: activeWindows, categories: screen.categories.chosen,
    hasTags: Boolean(screen.tagFilters?.selected.length), now: new Date(), knownIds,
  })
  if (!items.length) return null
  return <section className="sq-results" aria-labelledby="sq-unknown-end-title">
    <h2 id="sq-unknown-end-title">{activeWindows === undefined ? 'More campus events' : 'Possible options'}</h2>
    <p>These events have a published start but no published end. {activeWindows === undefined
      ? 'Check the organizer’s listing before making plans.'
      : 'They start during your free time, but we cannot confirm when you can leave.'}</p>
    <ul>
      {items.map(item => <li key={item.id} className="sq-source-note">
        <strong>{item.title}</strong><br />
        {item.when} · End time not announced<br />
        {item.host} · {item.location}<br />
        <a className="sq-text-link" href={item.sourceUrl}>Official SCU listing<span className="sq-visually-hidden"> for {item.title}</span></a>
      </li>)}
    </ul>
  </section>
}
