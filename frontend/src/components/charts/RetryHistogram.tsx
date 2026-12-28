import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Metrics } from '../../lib/types'
import { AXIS, GRID, TooltipBox } from './ChartTooltip'

const COLOR = '#257de0'

/** Distribution of how many attempts delivered events needed - the shape of the retry curve. */
export function RetryHistogram({ data }: { data: Metrics['attemptsHistogram'] }) {
  const max = Math.max(5, ...data.map((d) => d.attempts))
  const rows = Array.from({ length: max }, (_, i) => ({ attempts: i + 1, count: data.find((d) => d.attempts === i + 1)?.count ?? 0 }))
  const total = rows.reduce((n, r) => n + r.count, 0)
  return (
    <div className="h-full px-2 pb-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 18, right: 12, bottom: 0, left: -12 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="attempts" {...AXIS} tickFormatter={(v) => (v === 1 ? '1st try' : `${v}`)} />
          <YAxis allowDecimals={false} {...AXIS} width={40} />
          <Tooltip cursor={{ fill: 'rgba(30,31,33,0.04)' }} content={({ active, payload }) => {
            if (!active || !payload?.length) return null
            const r = payload[0].payload as (typeof rows)[number]
            return <TooltipBox title={r.attempts === 1 ? 'Delivered on first attempt' : `Delivered on attempt ${r.attempts}`}
              rows={[{ label: 'Events', value: String(r.count), color: COLOR }, { label: 'Share of delivered', value: total ? `${((r.count / total) * 100).toFixed(1)}%` : '—' }]} />
          }} />
          <Bar dataKey="count" fill={COLOR} radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={false}>
            <LabelList dataKey="count" position="top" fill="#6d6e6f" fontSize={11} formatter={(v) => (Number(v) > 0 ? v : '')} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
