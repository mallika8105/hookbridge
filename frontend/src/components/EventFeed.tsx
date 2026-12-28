import type { EventStatus, EventSummary } from '../lib/types'
import { HttpStatus, StatusBadge } from './StatusBadge'

const filters: { value: EventStatus | undefined; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'RETRYING', label: 'Retrying' },
  { value: 'DLQ', label: 'DLQ' },
  { value: 'REJECTED', label: 'Rejected' },
]

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

interface Props {
  events: EventSummary[]
  filter: EventStatus | undefined
  onFilter: (s: EventStatus | undefined) => void
  onSelect: (id: number) => void
  selectedId: number | null
  hasMore: boolean
  onLoadMore: () => void
  flashIds: Set<number>
}

export function EventFeed({ events, filter, onFilter, onSelect, selectedId, hasMore, onLoadMore, flashIds }: Props) {
  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900/40">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <h2 className="text-sm font-semibold">Live event feed</h2>
        <div className="flex gap-1" role="tablist">
          {filters.map((f) => (
            <button key={f.label} role="tab" aria-selected={filter === f.value} onClick={() => onFilter(f.value)}
              className={`rounded-md px-2.5 py-1 text-xs ${filter === f.value ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
              {f.label}
            </button>
          ))}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-900 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2 font-medium">#</th>
              <th className="px-2 py-2 font-medium">Event</th>
              <th className="px-2 py-2 font-medium">Status</th>
              <th className="px-2 py-2 text-right font-medium">Attempts</th>
              <th className="px-2 py-2 text-right font-medium">Last HTTP</th>
              <th className="px-2 py-2 text-right font-medium">Latency</th>
              <th className="px-4 py-2 text-right font-medium">Received</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {events.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No events yet — use “Send test” on an endpoint.</td></tr>
            )}
            {events.map((e) => (
              <tr key={e.id} onClick={() => onSelect(e.id)}
                className={`cursor-pointer transition-colors ${selectedId === e.id ? 'bg-sky-500/10' : 'hover:bg-slate-800/50'} ${flashIds.has(e.id) ? 'animate-pulse' : ''}`}>
                <td className="px-4 py-2 font-mono text-slate-500">{e.id}</td>
                <td className="px-2 py-2">
                  <div className="font-medium text-slate-200">{e.event_type ?? e.rejection_reason ?? '—'}</div>
                  <div className="text-[11px] text-slate-500">{e.provider}</div>
                </td>
                <td className="px-2 py-2"><StatusBadge status={e.status} /></td>
                <td className="px-2 py-2 text-right tabular-nums">{e.attempts}</td>
                <td className="px-2 py-2 text-right"><HttpStatus code={e.last_http_status} /></td>
                <td className="px-2 py-2 text-right tabular-nums text-slate-300">{e.last_latency_ms != null ? `${e.last_latency_ms} ms` : '—'}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-400">{time(e.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {hasMore && (
          <div className="p-3 text-center">
            <button onClick={onLoadMore} className="rounded-md bg-slate-800 px-3 py-1.5 text-xs hover:bg-slate-700">Load older</button>
          </div>
        )}
      </div>
    </section>
  )
}
