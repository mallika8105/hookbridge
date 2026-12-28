import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { Endpoint, EventStatus, EventSummary, EventUpdate, User } from '../lib/types'
import { useEventStream } from '../hooks/useEventStream'
import { StatsBar } from './StatsBar'
import { EndpointsPanel } from './EndpointsPanel'
import { MockTargetPanel } from './MockTargetPanel'
import { EventFeed } from './EventFeed'
import { EventInspector } from './EventInspector'

export function Dashboard({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([])
  const [events, setEvents] = useState<EventSummary[]>([])
  const [nextCursor, setNextCursor] = useState<number | null>(null)
  const [filter, setFilter] = useState<EventStatus | undefined>()
  const [counts, setCounts] = useState<Partial<Record<EventStatus, number>>>({})
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [flashIds, setFlashIds] = useState<Set<number>>(new Set())
  const [inspectorVersion, setInspectorVersion] = useState(0)

  const loadEndpoints = useCallback(() => api.listEndpoints().then((r) => setEndpoints(r.endpoints)), [])
  const loadStats = useCallback(() => api.stats().then((r) => setCounts(r.counts)), [])
  const loadEvents = useCallback(async (status: EventStatus | undefined) => {
    const r = await api.listEvents({ status })
    setEvents(r.events)
    setNextCursor(r.nextCursor)
  }, [])

  useEffect(() => {
    loadEndpoints()
    loadStats()
  }, [loadEndpoints, loadStats])
  useEffect(() => {
    loadEvents(filter)
  }, [filter, loadEvents])

  const onUpdate = useCallback(
    (u: EventUpdate) => {
      if (u.eventId === selectedId) setInspectorVersion((v) => v + 1)
      setFlashIds((s) => new Set(s).add(u.eventId))
      setTimeout(() => setFlashIds((s) => { const n = new Set(s); n.delete(u.eventId); return n }), 1200)
      setEvents((prev) => {
        const idx = prev.findIndex((e) => e.id === u.eventId)
        if (idx === -1) {
          // New event: refetch the head of the list so it appears with full details.
          if (!filter || filter === u.status) loadEvents(filter)
          return prev
        }
        const updated: EventSummary = {
          ...prev[idx],
          status: u.status,
          attempts: u.attempts,
          last_http_status: u.httpStatus ?? prev[idx].last_http_status,
          last_latency_ms: u.latencyMs ?? prev[idx].last_latency_ms,
          updated_at: u.at,
        }
        if (filter && filter !== u.status) return prev.filter((e) => e.id !== u.eventId)
        const next = [...prev]
        next[idx] = updated
        return next
      })
      loadStats()
    },
    [filter, loadEvents, loadStats, selectedId],
  )
  const stream = useEventStream(onUpdate)

  const loadMore = async () => {
    if (!nextCursor) return
    const r = await api.listEvents({ status: filter, cursor: nextCursor })
    setEvents((prev) => [...prev, ...r.events])
    setNextCursor(r.nextCursor)
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-800 px-6 py-3">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-7 w-7" />
          <span className="font-semibold tracking-tight">HookBridge</span>
          <span className={`ml-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] ${stream === 'live' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${stream === 'live' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {stream === 'live' ? 'Live' : stream === 'connecting' ? 'Connecting' : 'Reconnecting'}
          </span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-400">{user.email}</span>
          <button onClick={onSignOut} className="text-slate-300 hover:text-white">Sign out</button>
        </div>
      </header>
      <main className="grid min-h-0 flex-1 gap-4 overflow-hidden p-6 lg:grid-cols-[380px_1fr]">
        <div className="min-h-0 space-y-4 overflow-auto">
          <EndpointsPanel endpoints={endpoints} onChange={loadEndpoints} />
          <MockTargetPanel />
        </div>
        <div className="flex min-h-0 flex-col gap-4">
          <StatsBar counts={counts} />
          <EventFeed events={events} filter={filter} onFilter={setFilter} onSelect={setSelectedId} selectedId={selectedId}
            hasMore={nextCursor !== null} onLoadMore={loadMore} flashIds={flashIds} />
        </div>
      </main>
      {selectedId !== null && (
        <EventInspector eventId={selectedId} version={inspectorVersion} onClose={() => setSelectedId(null)} />
      )}
    </div>
  )
}
