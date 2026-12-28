import { useEffect, useState } from 'react'
import { NavLink, Link } from 'react-router'
import { LayoutDashboard, Activity, Webhook, Inbox, FlaskConical, type LucideIcon } from 'lucide-react'
import { api } from '../lib/api'
import { useLive } from '../lib/live'
import type { MockTargetConfig } from '../lib/types'

const nav: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/events', label: 'Events', icon: Activity },
  { to: '/endpoints', label: 'Endpoints', icon: Webhook },
  { to: '/dead-letter', label: 'Dead-letter queue', icon: Inbox },
]

const tools: { to: string; label: string; icon: LucideIcon }[] = [{ to: '/simulator', label: 'Target simulator', icon: FlaskConical }]

const modeLabel: Record<MockTargetConfig['mode'], string> = {
  ok: 'Responding 200',
  fail_first_n: 'Failing first attempts',
  random: 'Flaky responses',
  slow: 'Slow responses',
  always_fail: 'Down (always 5xx)',
}

function Item({ to, label, icon: Icon, badge }: { to: string; label: string; icon: LucideIcon; badge?: number }) {
  return (
    <NavLink to={to} end={to === '/'}
      className={({ isActive }) =>
        `flex h-9 items-center gap-3 rounded-md px-3 text-[14px] transition-colors ${isActive ? 'bg-chrome-3 text-chrome-ink' : 'text-chrome-ink-2 hover:bg-chrome-2 hover:text-chrome-ink'}`
      }>
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
      <span className="flex-1 truncate">{label}</span>
      {badge ? <span className="rounded-full bg-[#5a2b2a] px-1.5 text-[11px] font-semibold text-[#ffb3b0] tabular-nums">{badge}</span> : null}
    </NavLink>
  )
}

export function Sidebar() {
  const [dlq, setDlq] = useState(0)
  const [mock, setMock] = useState<MockTargetConfig | null>(null)

  const refresh = () => {
    api.stats().then((r) => setDlq(r.counts.DLQ ?? 0)).catch(() => {})
    api.getMockConfig().then((r) => setMock(r.config)).catch(() => setMock(null))
  }
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 10_000)
    return () => clearInterval(t)
  }, [])
  useLive((u) => {
    if (u.status === 'DLQ' || u.status === 'RECEIVED') refresh()
  })

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-black/20 bg-chrome">
      <nav className="space-y-0.5 px-3 pt-3">
        {nav.map((n) => <Item key={n.to} {...n} badge={n.to === '/dead-letter' ? dlq : undefined} />)}
      </nav>
      <div className="mx-3 my-4 border-t border-chrome-3" />
      <p className="px-6 pb-1.5 text-[12px] font-medium text-chrome-ink-2">Tools</p>
      <nav className="space-y-0.5 px-3">
        {tools.map((n) => <Item key={n.to} {...n} />)}
      </nav>

      <div className="mt-auto p-3">
        {mock && (
          <Link to="/simulator" className="block rounded-lg border border-chrome-3 bg-chrome-2 px-3.5 py-3 hover:border-[#4a4b50]">
            <div className="flex items-center gap-2 text-[13px] text-chrome-ink">
              <span className={`h-2 w-2 rounded-full ${mock.mode === 'ok' ? 'bg-[#3ec25a]' : mock.mode === 'always_fail' ? 'bg-[#ef5350]' : 'bg-[#f5b335]'}`} />
              Mock target
            </div>
            <p className="mt-1 text-[12px] text-chrome-ink-2">{modeLabel[mock.mode]}</p>
          </Link>
        )}
      </div>
    </aside>
  )
}
