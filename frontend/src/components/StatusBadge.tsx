import type { EventStatus } from '../lib/types'

const styles: Record<EventStatus, string> = {
  RECEIVED: 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  DELIVERED: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  RETRYING: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
  DLQ: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
  REJECTED: 'bg-slate-500/15 text-slate-300 ring-slate-500/30',
}

export function StatusBadge({ status }: { status: EventStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset ${styles[status]}`}>
      {status}
    </span>
  )
}

export function HttpStatus({ code }: { code: number | null | undefined }) {
  if (code == null) return <span className="text-slate-500">—</span>
  const color = code < 300 ? 'text-emerald-300' : code < 500 ? 'text-amber-300' : 'text-rose-300'
  return <span className={`font-mono ${color}`}>{code}</span>
}
