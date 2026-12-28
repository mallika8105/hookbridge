import { useEffect, useState } from 'react'
import { FlaskConical, Check } from 'lucide-react'
import { api } from '../lib/api'
import type { MockTargetConfig } from '../lib/types'
import { PageHeader } from '../layout/PageHeader'
import { Card, CardHeader } from '../components/ui/Card'
import { Field, Input, Select } from '../components/ui/Field'

const MODES: { value: MockTargetConfig['mode']; title: string; body: string }[] = [
  { value: 'ok', title: 'Healthy', body: 'Every request gets 200 OK.' },
  { value: 'fail_first_n', title: 'Transient outage', body: 'Fails the first N attempts of each event, then recovers.' },
  { value: 'random', title: 'Flaky', body: 'Fails a random share of attempts with a 5xx.' },
  { value: 'slow', title: 'Slow', body: 'Waits before answering 200 — test timeouts and latency.' },
  { value: 'always_fail', title: 'Down', body: 'Always answers 5xx. Events end in the dead-letter queue.' },
]

export function Simulator() {
  const [cfg, setCfg] = useState<MockTargetConfig | null>(null)
  const [stats, setStats] = useState<{ received: number; ok: number; failed: number } | null>(null)
  const [url, setUrl] = useState<string | null>(null)

  const load = () => api.getMockConfig().then((r) => { setCfg(r.config); setStats(r.stats) }).catch(() => setCfg(null))
  useEffect(() => {
    load()
    api.meta().then((m) => setUrl(m.mockTargetUrl)).catch(() => {})
    const t = setInterval(load, 3000)
    return () => clearInterval(t)
  }, [])

  const update = async (patch: Partial<MockTargetConfig>) => setCfg((await api.setMockConfig(patch)).config)

  return (
    <>
      <PageHeader icon={FlaskConical} title="Target simulator" description="A built-in receiver that behaves like a healthy, flaky or failing downstream service" />
      <div className="grid gap-6 px-8 py-6 xl:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader title="Behaviour" subtitle="Applies to every endpoint that delivers to the mock target" />
          <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2" role="radiogroup" aria-label="Simulator mode">
            {MODES.map((m) => {
              const on = cfg?.mode === m.value
              return (
                <button key={m.value} role="radio" aria-checked={on} onClick={() => update({ mode: m.value })}
                  className={`relative rounded-lg border p-4 text-left transition-colors ${on ? 'border-accent bg-accent-soft/60 ring-1 ring-accent' : 'border-line hover:border-line-strong'}`}>
                  {on && <Check className="absolute top-3.5 right-3.5 h-4 w-4 text-accent" />}
                  <p className="text-sm font-medium text-ink">{m.title}</p>
                  <p className="mt-1 pr-6 text-[13px] text-ink-2">{m.body}</p>
                </button>
              )
            })}
          </div>
          {cfg && cfg.mode !== 'ok' && (
            <div className="grid gap-4 border-t border-line px-5 py-4 sm:grid-cols-2">
              {cfg.mode === 'fail_first_n' && (
                <Field label="Failing attempts per event" htmlFor="sim-n">
                  <Input id="sim-n" type="number" min={0} max={20} value={cfg.failFirstN} onChange={(e) => update({ failFirstN: Number(e.target.value) })} />
                </Field>
              )}
              {cfg.mode === 'random' && (
                <Field label={`Failure rate · ${Math.round(cfg.failRate * 100)}% of attempts`} htmlFor="sim-rate">
                  <input id="sim-rate" type="range" min={0} max={1} step={0.05} value={cfg.failRate} onChange={(e) => update({ failRate: Number(e.target.value) })} className="w-full accent-[#2f6fdb]" />
                </Field>
              )}
              {cfg.mode === 'slow' && (
                <Field label="Response delay (ms)" htmlFor="sim-lat">
                  <Input id="sim-lat" type="number" min={0} max={30000} step={250} value={cfg.latencyMs} onChange={(e) => update({ latencyMs: Number(e.target.value) })} />
                </Field>
              )}
              {cfg.mode !== 'slow' && (
                <Field label="Failure status code" htmlFor="sim-status">
                  <Select id="sim-status" value={cfg.failStatus} onChange={(e) => update({ failStatus: Number(e.target.value) as MockTargetConfig['failStatus'] })}>
                    {[500, 502, 503, 504].map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select>
                </Field>
              )}
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Requests received" subtitle="Since the API started" />
            <dl className="grid grid-cols-3 border-t border-line text-center">
              {[
                ['Total', stats?.received],
                ['Answered 2xx', stats?.ok],
                ['Answered 5xx', stats?.failed],
              ].map(([l, v]) => (
                <div key={String(l)} className="border-r border-line px-2 py-4 last:border-0">
                  <dd className="text-2xl font-light text-ink tabular-nums">{v ?? '—'}</dd>
                  <dt className="mt-1 text-[12px] text-ink-2">{l}</dt>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <CardHeader title="Target URL" subtitle="Use this as an endpoint's target" />
            <p className="px-5 pb-4 font-mono text-[12.5px] break-all text-ink">{url ?? '—'}</p>
          </Card>
        </div>
      </div>
    </>
  )
}
