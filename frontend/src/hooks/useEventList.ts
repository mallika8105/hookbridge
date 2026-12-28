import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useLive } from '../lib/live'
import type { EventStatus, EventSummary } from '../lib/types'

/** Paged event list that stays current with live SSE updates. */
export function useEventList(filters: { status?: EventStatus; q?: string; endpointId?: number }) {
  const [events, setEvents] = useState<EventSummary[] | null>(null)
  const [nextCursor, setNextCursor] = useState<number | null>(null)
  const [flashIds, setFlashIds] = useState<Set<number>>(new Set())
  const refetchTimer = useRef<number | undefined>(undefined)
  const key = JSON.stringify(filters)

  const load = useCallback(async () => {
    const r = await api.listEvents({ ...filters, limit: 40 })
    setEvents(r.events)
    setNextCursor(r.nextCursor)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    setEvents(null)
    load()
  }, [load])

  useLive((u) => {
    setFlashIds((s) => new Set(s).add(u.eventId))
    window.setTimeout(() => setFlashIds((s) => { const n = new Set(s); n.delete(u.eventId); return n }), 1500)
    setEvents((prev) => {
      if (!prev) return prev
      const i = prev.findIndex((e) => e.id === u.eventId)
      if (i === -1) {
        window.clearTimeout(refetchTimer.current)
        refetchTimer.current = window.setTimeout(load, 400)
        return prev
      }
      if (filters.status && filters.status !== u.status) return prev.filter((e) => e.id !== u.eventId)
      const next = [...prev]
      next[i] = { ...prev[i], status: u.status, attempts: u.attempts, last_http_status: u.httpStatus ?? prev[i].last_http_status, last_latency_ms: u.latencyMs ?? prev[i].last_latency_ms, updated_at: u.at }
      return next
    })
  })

  const loadMore = async () => {
    if (!nextCursor) return
    const r = await api.listEvents({ ...filters, cursor: nextCursor, limit: 40 })
    setEvents((p) => [...(p ?? []), ...r.events])
    setNextCursor(r.nextCursor)
  }

  return { events, hasMore: nextCursor !== null, loadMore, flashIds, reload: load }
}
