import { Activity, type LucideIcon } from 'lucide-react'
import type { EventSummary } from '../lib/types'
import { fmtDateTime, fmtMs, timeAgo } from '../lib/format'
import { HttpCode, StatusBadge } from './ui/StatusBadge'
import { Empty, Skeleton } from './ui/Empty'
import { ProviderMark } from './ProviderMark'

interface Props {
  events: EventSummary[] | null
  selectedId?: number | null
  onSelect: (id: number) => void
  flashIds?: Set<number>
  emptyTitle?: string
  emptyHint?: string
  emptyIcon?: LucideIcon
  /** extra trailing cell, e.g. a Replay button on the DLQ page */
  action?: (e: EventSummary) => React.ReactNode
}

export function EventsTable({ events, selectedId, onSelect, flashIds, emptyTitle = 'No events yet', emptyHint, emptyIcon = Activity, action }: Props) {
  if (events === null) {
    return (
      <div className="space-y-3 p-5">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9" />)}
      </div>
    )
  }
  if (events.length === 0) return <Empty icon={emptyIcon} title={emptyTitle}>{emptyHint}</Empty>

  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-line text-[12px] whitespace-nowrap text-ink-2">
          <th className="py-2.5 pr-3 pl-5 font-medium">Event</th>
          <th className="px-3 py-2.5 font-medium">Status</th>
          <th className="px-3 py-2.5 font-medium">Endpoint</th>
          <th className="px-3 py-2.5 text-right font-medium">Attempts</th>
          <th className="px-3 py-2.5 text-right font-medium">Last response</th>
          <th className="px-3 py-2.5 text-right font-medium">Latency</th>
          <th className="py-2.5 pr-5 pl-3 text-right font-medium">Received</th>
          {action && <th className="w-0 py-2.5 pr-5" />}
        </tr>
      </thead>
      <tbody>
        {events.map((e) => (
          <tr key={e.id} onClick={() => onSelect(e.id)}
            className={`cursor-pointer border-b border-line last:border-b-0 transition-colors ${selectedId === e.id ? 'bg-accent-soft' : flashIds?.has(e.id) ? 'bg-[#fffbea]' : 'hover:bg-canvas'}`}>
            <td className="py-2.5 pr-3 pl-5">
              <div className="flex items-center gap-2.5">
                <ProviderMark provider={e.provider} />
                <div className="min-w-0">
                  <div className="truncate font-medium text-ink">{e.event_type ?? 'Unparsed request'}</div>
                  <div className="truncate font-mono text-[11.5px] text-ink-3">#{e.id} · {e.idempotency_key ?? e.rejection_reason}</div>
                </div>
              </div>
            </td>
            <td className="px-3 py-2.5"><StatusBadge status={e.status} /></td>
            <td className="max-w-40 truncate px-3 py-2.5 text-ink-2">{e.endpoint_name}</td>
            <td className="px-3 py-2.5 text-right tabular-nums text-ink">{e.attempts}</td>
            <td className="px-3 py-2.5 text-right"><HttpCode code={e.last_http_status} /></td>
            <td className="px-3 py-2.5 text-right tabular-nums text-ink-2">{fmtMs(e.last_latency_ms)}</td>
            <td className="py-2.5 pr-5 pl-3 text-right whitespace-nowrap text-ink-2" title={fmtDateTime(e.created_at)}>{timeAgo(e.created_at)}</td>
            {action && <td className="py-2.5 pr-5" onClick={(ev) => ev.stopPropagation()}>{action(e)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
