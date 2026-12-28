import type { EventStatus } from '../lib/types'

const tiles: { key: EventStatus; label: string; color: string }[] = [
  { key: 'DELIVERED', label: 'Delivered', color: 'text-emerald-300' },
  { key: 'RETRYING', label: 'Retrying', color: 'text-amber-300' },
  { key: 'DLQ', label: 'Dead-letter', color: 'text-rose-300' },
  { key: 'REJECTED', label: 'Rejected', color: 'text-slate-300' },
]

export function StatsBar({ counts }: { counts: Partial<Record<EventStatus, number>> }) {
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0)
  const accepted = total - (counts.REJECTED ?? 0)
  const rate = accepted > 0 ? (((counts.DELIVERED ?? 0) / accepted) * 100).toFixed(1) : '—'
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
      <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
        <div className="text-xs text-slate-400">Delivery rate</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums text-sky-300">{rate}{rate !== '—' && '%'}</div>
      </div>
      {tiles.map((t) => (
        <div key={t.key} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
          <div className="text-xs text-slate-400">{t.label}</div>
          <div className={`mt-1 text-2xl font-semibold tabular-nums ${t.color}`}>{counts[t.key] ?? 0}</div>
        </div>
      ))}
    </div>
  )
}
