import type { EventStatus } from '../../lib/types'
import { STATUS } from '../../lib/status'

export function StatusBadge({ status }: { status: EventStatus }) {
  const m = STATUS[status]
  const Icon = m.icon
  return (
    <span className={`inline-flex items-center gap-1 rounded-full py-0.5 pr-2 pl-1.5 text-xs font-medium whitespace-nowrap ${m.badge}`}>
      <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
      {m.label}
    </span>
  )
}

export function HttpCode({ code }: { code: number | null | undefined }) {
  if (code == null) return <span className="text-ink-3">—</span>
  const color = code < 300 ? 'text-good' : code < 500 ? 'text-warn' : 'text-bad'
  return <span className={`font-mono text-[13px] font-medium ${color}`}>{code}</span>
}
