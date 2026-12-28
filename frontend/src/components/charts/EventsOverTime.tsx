import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Metrics, MetricsRange } from '../../lib/types'
import { STATUS } from '../../lib/status'
import { AXIS, GRID, Legend, TooltipBox } from './ChartTooltip'

const SERIES = [
  { key: 'delivered', label: 'Delivered', color: STATUS.DELIVERED.chart },
  { key: 'in_flight', label: 'In flight', color: STATUS.RETRYING.chart },
  { key: 'dlq', label: 'Dead-lettered', color: STATUS.DLQ.chart },
  { key: 'rejected', label: 'Rejected', color: STATUS.REJECTED.chart },
] as const

function tick(range: MetricsRange) {
  return (v: string) => {
    const d = new Date(v)
    if (range === '7d') return d.toLocaleDateString([], { day: 'numeric', month: 'short' })
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
}

export function EventsOverTime({ data }: { data: Metrics }) {
  const fmt = tick(data.range)
  const totals = SERIES.map((s) => ({ ...s, total: data.series.reduce((n, b) => n + b[s.key], 0) }))
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-2"><Legend items={totals.map((s) => ({ label: s.label, color: s.color, value: String(s.total) }))} /></div>
      <div className="min-h-0 flex-1 px-2 pb-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.series} margin={{ top: 8, right: 12, bottom: 0, left: -12 }} barCategoryGap="18%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="bucket" tickFormatter={fmt} {...AXIS} minTickGap={28} />
            <YAxis allowDecimals={false} {...AXIS} width={40} />
            <Tooltip cursor={{ fill: 'rgba(30,31,33,0.04)' }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null
                const row = payload[0].payload as Metrics['series'][number]
                const sum = SERIES.reduce((n, s) => n + row[s.key], 0)
                return <TooltipBox title={new Date(String(label)).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  rows={SERIES.map((s) => ({ label: s.label, value: String(row[s.key]), color: s.color }))} footer={`${sum} events`} />
              }} />
            {SERIES.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} stackId="events" fill={s.color} stroke="#fff" strokeWidth={1} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
