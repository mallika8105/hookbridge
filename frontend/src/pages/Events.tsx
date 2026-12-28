import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Activity, Search, X } from 'lucide-react'
import { api } from '../lib/api'
import type { Endpoint, EventStatus } from '../lib/types'
import { PageHeader } from '../layout/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/Field'
import { EventsTable } from '../components/EventsTable'
import { EventInspector } from '../components/EventInspector'
import { useEventList } from '../hooks/useEventList'

const TABS: { value: EventStatus | ''; label: string }[] = [
  { value: '', label: 'All events' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'RETRYING', label: 'Retrying' },
  { value: 'DLQ', label: 'Dead-lettered' },
  { value: 'REJECTED', label: 'Rejected' },
]

export function Events() {
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? '') as EventStatus | ''
  const q = params.get('q') ?? ''
  const endpointId = params.get('endpoint') ? Number(params.get('endpoint')) : undefined
  const [endpoints, setEndpoints] = useState<Endpoint[]>([])
  const [selected, setSelected] = useState<number | null>(null)

  useEffect(() => { api.listEndpoints().then((r) => setEndpoints(r.endpoints)).catch(() => {}) }, [])
  const { events, hasMore, loadMore, flashIds } = useEventList({ status: status || undefined, q: q || undefined, endpointId })

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next)
  }

  return (
    <>
      <PageHeader icon={Activity} title="Events" description="Every webhook received, with its delivery attempts">
        <nav className="-mb-px flex gap-6" role="tablist">
          {TABS.map((t) => (
            <button key={t.label} role="tab" aria-selected={status === t.value} onClick={() => set('status', t.value)}
              className={`border-b-2 pb-2.5 text-sm font-medium transition-colors ${status === t.value ? 'border-ink text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}>
              {t.label}
            </button>
          ))}
        </nav>
      </PageHeader>

      <div className="px-8 py-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="w-56">
            <Select aria-label="Filter by endpoint" value={endpointId ?? ''} onChange={(e) => set('endpoint', e.target.value)}>
              <option value="">All endpoints</option>
              {endpoints.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </div>
          {q && (
            <span className="inline-flex h-8 items-center gap-2 rounded-md border border-line-strong bg-white pr-1 pl-2.5 text-[13px] text-ink">
              <Search className="h-3.5 w-3.5 text-ink-2" /> “{q}”
              <button aria-label="Clear search" onClick={() => set('q', '')} className="rounded p-1 text-ink-3 hover:bg-canvas hover:text-ink"><X className="h-3.5 w-3.5" /></button>
            </span>
          )}
          <span className="ml-auto text-[13px] text-ink-2">{events ? `${events.length}${hasMore ? '+' : ''} events` : ''}</span>
        </div>
        <Card className="overflow-hidden">
          <EventsTable events={events} selectedId={selected} onSelect={setSelected} flashIds={flashIds}
            emptyTitle={q ? 'No events match your search' : 'No events yet'}
            emptyHint={q ? 'Search matches an event ID, an idempotency key or an event type.' : 'Use “Send test event” on an endpoint, or point a provider at its ingest URL.'} />
          {hasMore && <div className="border-t border-line p-3 text-center"><Button size="sm" onClick={loadMore}>Load older events</Button></div>}
        </Card>
      </div>
      {selected !== null && <EventInspector eventId={selected} onClose={() => setSelected(null)} />}
    </>
  )
}
