import { useEffect, useRef, useState } from 'react'
import { tokenStore } from '../lib/api'
import type { EventUpdate } from '../lib/types'

export type StreamState = 'connecting' | 'live' | 'reconnecting'

/** Subscribes to /api/events/stream; EventSource reconnects on its own (server sends retry: 3000). */
export function useEventStream(onUpdate: (u: EventUpdate) => void): StreamState {
  const [state, setState] = useState<StreamState>('connecting')
  const handler = useRef(onUpdate)
  handler.current = onUpdate

  useEffect(() => {
    const token = tokenStore.get()
    if (!token) return
    const es = new EventSource(`/api/events/stream?token=${encodeURIComponent(token)}`)
    es.addEventListener('ready', () => setState('live'))
    es.addEventListener('event-update', (e) => handler.current(JSON.parse((e as MessageEvent).data) as EventUpdate))
    es.onerror = () => setState('reconnecting')
    return () => es.close()
  }, [])

  return state
}
