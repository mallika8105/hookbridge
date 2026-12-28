import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { EventStatus } from '../../lib/types'
import { STATUS } from '../../lib/status'
import { TooltipBox } from './ChartTooltip'

const ORDER: { status: EventStatus[]; label: string; color: string }[] = [
  { status: ['DELIVERED'], label: 'Delivered', color: STATUS.DELIVERED.chart },
  { status: ['RECEIVED', 'RETRYING'], label: 'In flight', color: STATUS.RETRYING.chart },
  { status: ['DLQ'], label: 'Dead-lettered', color: STATUS.DLQ.chart },
  { status: ['REJECTED'], label: 'Rejected', color: STATUS.REJECTED.chart },
]

export function OutcomeDonut({ counts }: { counts: Partial<Record<EventStatus, number>> }) {
  const slices = ORDER.map((o) => ({ ...o, value: o.status.reduce((n, s) => n + (counts[s] ?? 0), 0) }))
  const total = slices.reduce((n, s) => n + s.value, 0)
  const pct = (v: number) => (total ? `${((v / total) * 100).toFixed(1)}%` : '0%')

  return (
    <div className="flex h-full items-center gap-6 px-5 pb-4">
      <div className="relative h-full max-h-56 min-h-40 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={total ? slices : [{ label: 'none', value: 1, color: '#efedec' }]} dataKey="value" nameKey="label"
              innerRadius="64%" outerRadius="92%" startAngle={90} endAngle={-270} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {(total ? slices : [{ color: '#efedec' }]).map((s, i) => <Cell key={i} fill={s.color} />)}
            </Pie>
            {total > 0 && (
              <Tooltip content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const s = payload[0].payload as (typeof slices)[number]
                return <TooltipBox title={s.label} rows={[{ label: 'Events', value: String(s.value), color: s.color }, { label: 'Share', value: pct(s.value) }]} />
              }} />
            )}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-light text-ink tabular-nums">{total}</span>
          <span className="text-[12px] text-ink-2">events</span>
        </div>
      </div>
      <ul className="w-52 shrink-0 space-y-2.5 text-[13px]">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 whitespace-nowrap text-ink-2"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />{s.label}</span>
            <span className="whitespace-nowrap text-ink tabular-nums">{s.value} <span className="text-ink-3">· {pct(s.value)}</span></span>
          </li>
        ))}
      </ul>
    </div>
  )
}
