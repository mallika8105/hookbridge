import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { tokenStore } from './api'
import type { EventUpdate } from './types'

export type StreamState = 'connecting' | 'live' | 'reconnecting'
type Listener = (u: EventUpdate) => void

interface LiveCtx {
  state: StreamState
  subscribe: (fn: Listener) => () => void
}

const Ctx = createContext<LiveCtx | null>(null)

/** One EventSource for the whole app; pages subscribe to the updates they care about. */
export function LiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StreamState>('connecting')
  const listeners = useRef(new Set<Listener>())

  useEffect(() => {
    const token = tokenStore.get()
    if (!token) return
    const es = new EventSource(`/api/events/stream?token=${encodeURIComponent(token)}`)
    es.addEventListener('ready', () => setState('live'))
    es.addEventListener('event-update', (e) => {
      const update = JSON.parse((e as MessageEvent).data) as EventUpdate
      listeners.current.forEach((fn) => fn(update))
    })
    es.onerror = () => setState('reconnecting')
    return () => es.close()
  }, [])

  const subscribe = (fn: Listener) => {
    listeners.current.add(fn)
    return () => listeners.current.delete(fn)
  }

  return <Ctx.Provider value={{ state, subscribe }}>{children}</Ctx.Provider>
}

export function useLive(onUpdate?: Listener): StreamState {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useLive outside LiveProvider')
  const handler = useRef(onUpdate)
  handler.current = onUpdate
  useEffect(() => ctx.subscribe((u) => handler.current?.(u)), [ctx])
  return ctx.state
}
