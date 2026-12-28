import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { MockTargetConfig } from '../lib/types'

const modes: { value: MockTargetConfig['mode']; label: string; hint: string }[] = [
  { value: 'ok', label: '200 OK', hint: 'Every delivery succeeds' },
  { value: 'fail_first_n', label: 'Fail first N', hint: 'Transient outage, recovers on retry' },
  { value: 'random', label: 'Flaky', hint: 'Random 5xx at the given rate' },
  { value: 'slow', label: 'Slow', hint: 'Adds latency before 200' },
  { value: 'always_fail', label: 'Down', hint: 'Always 5xx → ends in DLQ' },
]

export function MockTargetPanel() {
  const [cfg, setCfg] = useState<MockTargetConfig | null>(null)
  const [stats, setStats] = useState<{ received: number; ok: number; failed: number } | null>(null)

  const load = () => api.getMockConfig().then((r) => { setCfg(r.config); setStats(r.stats) }).catch(() => setCfg(null))
  useEffect(() => {
    load()
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [])

  const update = async (patch: Partial<MockTargetConfig>) => {
    const r = await api.setMockConfig(patch)
    setCfg(r.config)
  }

  if (!cfg) return null
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/40">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold">Mock target</h2>
          <p className="text-xs text-slate-400">Simulate how the downstream service behaves.</p>
        </div>
        {stats && (
          <div className="text-right font-mono text-[11px] text-slate-400">
            <span className="text-emerald-300">{stats.ok}</span> ok · <span className="text-rose-300">{stats.failed}</span> failed
          </div>
        )}
      </header>
      <div className="space-y-3 px-4 py-3">
        <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Mock target mode">
          {modes.map((m) => (
            <button key={m.value} role="radio" aria-checked={cfg.mode === m.value} title={m.hint} onClick={() => update({ mode: m.value })}
              className={`rounded-md px-1 py-1.5 text-[11px] font-medium ${cfg.mode === m.value ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400">{modes.find((m) => m.value === cfg.mode)?.hint}</p>
        {cfg.mode === 'fail_first_n' && (
          <label className="flex items-center justify-between text-xs text-slate-300">
            Fail first <input type="number" min={0} max={20} value={cfg.failFirstN} onChange={(e) => update({ failFirstN: Number(e.target.value) })}
              className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-right" /> attempts
          </label>
        )}
        {cfg.mode === 'random' && (
          <label className="flex items-center gap-3 text-xs text-slate-300">
            Failure rate
            <input type="range" min={0} max={1} step={0.05} value={cfg.failRate} onChange={(e) => update({ failRate: Number(e.target.value) })} className="flex-1" />
            <span className="w-10 text-right tabular-nums">{Math.round(cfg.failRate * 100)}%</span>
          </label>
        )}
        {cfg.mode === 'slow' && (
          <label className="flex items-center justify-between text-xs text-slate-300">
            Latency <input type="number" min={0} max={30000} step={250} value={cfg.latencyMs} onChange={(e) => update({ latencyMs: Number(e.target.value) })}
              className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-right" /> ms
          </label>
        )}
        {cfg.mode !== 'ok' && cfg.mode !== 'slow' && (
          <label className="flex items-center justify-between text-xs text-slate-300">
            Failure status
            <select value={cfg.failStatus} onChange={(e) => update({ failStatus: Number(e.target.value) as MockTargetConfig['failStatus'] })}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1">
              {[500, 502, 503, 504].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
      </div>
    </section>
  )
}
