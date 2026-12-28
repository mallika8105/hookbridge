import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { LayoutDashboard, ArrowUpRight } from 'lucide-react'
import { api } from '../lib/api'
import { useLive } from '../lib/live'
import type { Metrics, MetricsRange } from '../lib/types'
import { fmtMs, fmtNumber, timeAgo } from '../lib/format'
import { PageHeader } from '../layout/PageHeader'
import { Card, CardHeader } from '../components/ui/Card'
import { Segmented } from '../components/ui/Segmented'
import { Skeleton } from '../components/ui/Empty'
import { EventsOverTime } from '../components/charts/EventsOverTime'
import { OutcomeDonut } from '../components/charts/OutcomeDonut'
import { RetryHistogram } from '../components/charts/RetryHistogram'
import { ProviderMark } from '../components/ProviderMark'

const RANGE_LABEL: Record<MetricsRange, string> = { '1h': 'Last hour', '24h': 'Last 24 hours', '7d': 'Last 7 days' }

function Kpi({ label, value, sub, to }: { label: string; value: string; sub: string; to?: string }) {
  const body = (
    <Card className={`flex h-full flex-col items-center justify-center px-5 py-6 text-center ${to ? 'transition-colors hover:border-line-strong' : ''}`}>
      <p className="text-[15px] font-medium text-ink">{label}</p>
      <p className="mt-3 text-[44px] leading-none font-light tracking-tight text-ink tabular-nums">{value}</p>
      <p className="mt-3 text-[12px] text-ink-2">{sub}</p>
    </Card>
  )
  return to ? <Link to={to} className="block">{body}</Link> : body
}

export function Overview() {
  const [range, setRange] = useState<MetricsRange>('24h')
  const [data, setData] = useState<Metrics | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const load = useCallback(() => api.metrics(range).then(setData).catch(() => {}), [range])
  useEffect(() => {
    setData(null)
    load()
  }, [load])
  // Coalesce bursts of live updates into one refetch.
  useLive(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(load, 800)
  })

  const c = data?.counts ?? {}
  const total = Object.values(c).reduce((a, b) => a + (b ?? 0), 0)
  const accepted = total - (c.REJECTED ?? 0)
  const rate = accepted ? `${(((c.DELIVERED ?? 0) / accepted) * 100).toFixed(1)}% of accepted events` : 'No accepted events yet'

  return (
    <>
      <PageHeader icon={LayoutDashboard} title="Overview" description="Delivery health across all your endpoints"
        actions={<Segmented label="Time range" value={range} onChange={setRange}
          options={[{ value: '1h', label: '1h' }, { value: '24h', label: '24h' }, { value: '7d', label: '7d' }]} />} />

      <div className="space-y-6 px-8 py-6">
        <div className="grid grid-cols-2 gap-6 xl:grid-cols-4">
          {data ? (
            <>
              <Kpi label="Events received" value={fmtNumber(total)} sub={RANGE_LABEL[range]} to="/events" />
              <Kpi label="Delivered" value={fmtNumber(c.DELIVERED ?? 0)} sub={rate} />
              <Kpi label="Dead-lettered" value={fmtNumber(c.DLQ ?? 0)} sub={c.DLQ ? 'Needs replay' : 'Nothing waiting'} to="/dead-letter" />
              <Kpi label="p95 delivery latency" value={fmtMs(data.latency.p95)} sub={`p50 ${fmtMs(data.latency.p50)} · ${fmtNumber(data.latency.attempts)} attempts`} />
            </>
          ) : Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[168px] rounded-lg" />)}
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Card className="flex h-[360px] flex-col">
            <CardHeader title="Events received" subtitle={`Grouped by current status · ${RANGE_LABEL[range].toLowerCase()}`} />
            <div className="min-h-0 flex-1">{data ? <EventsOverTime data={data} /> : <Skeleton className="mx-5 h-[260px]" />}</div>
          </Card>
          <Card className="flex h-[360px] flex-col">
            <CardHeader title="Delivery outcome" subtitle="Share of events by final status" />
            <div className="min-h-0 flex-1">{data ? <OutcomeDonut counts={data.counts} /> : <Skeleton className="mx-5 h-[240px]" />}</div>
          </Card>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_1.6fr]">
          <Card className="flex h-[340px] flex-col">
            <CardHeader title="Attempts needed to deliver" subtitle="How often retries rescued a delivery" />
            <div className="min-h-0 flex-1">{data ? <RetryHistogram data={data.attemptsHistogram} /> : <Skeleton className="mx-5 h-[240px]" />}</div>
          </Card>
          <Card className="flex h-[340px] flex-col">
            <CardHeader title="Endpoint health" subtitle={RANGE_LABEL[range]}
              actions={<Link to="/endpoints" className="flex items-center gap-1 text-[13px] text-ink-2 hover:text-ink">Manage <ArrowUpRight className="h-3.5 w-3.5" /></Link>} />
            <div className="scroll-thin min-h-0 flex-1 overflow-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-y border-line text-[12px] text-ink-2">
                    <th className="py-2 pr-3 pl-5 font-medium">Endpoint</th>
                    <th className="px-3 py-2 text-right font-medium">Events</th>
                    <th className="w-[30%] px-3 py-2 font-medium">Delivered</th>
                    <th className="px-3 py-2 text-right font-medium">DLQ</th>
                    <th className="py-2 pr-5 pl-3 text-right font-medium">Last event</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.endpoints.map((e) => {
                    const acc = e.total - e.rejected
                    const p = acc ? (e.delivered / acc) * 100 : 0
                    return (
                      <tr key={e.id} className="border-b border-line last:border-0">
                        <td className="py-2.5 pr-3 pl-5">
                          <div className="flex items-center gap-2.5">
                            <ProviderMark provider={e.provider} />
                            <span className="truncate font-medium text-ink">{e.name}</span>
                            {!e.is_active && <span className="rounded bg-canvas px-1.5 text-[11px] text-ink-2 ring-1 ring-line">Disabled</span>}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-ink tabular-nums">{e.total}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas">
                              <div className="h-full rounded-full bg-[#0aac23]" style={{ width: `${p}%` }} />
                            </div>
                            <span className="w-12 text-right text-ink-2 tabular-nums">{acc ? `${p.toFixed(0)}%` : '—'}</span>
                          </div>
                        </td>
                        <td className={`px-3 py-2.5 text-right tabular-nums ${e.dlq ? 'font-medium text-bad' : 'text-ink-2'}`}>{e.dlq}</td>
                        <td className="py-2.5 pr-5 pl-3 text-right whitespace-nowrap text-ink-2">{e.last_event_at ? timeAgo(e.last_event_at) : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
