import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import type { Endpoint } from '../lib/types'

function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" className="shrink-0 text-[11px] text-sky-400 hover:underline"
      onClick={() => navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1200) })}>
      {done ? 'copied' : 'copy'}
    </button>
  )
}

export function EndpointsPanel({ endpoints, onChange }: { endpoints: Endpoint[]; onChange: () => void }) {
  const [provider, setProvider] = useState<'razorpay' | 'github'>('razorpay')
  const [name, setName] = useState('')
  const [targetUrl, setTargetUrl] = useState('')
  useEffect(() => {
    api.meta().then((m) => setTargetUrl((t) => t || (m.mockTargetUrl ?? ''))).catch(() => {})
  }, [])
  const [error, setError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState<number | null>(null)

  async function create(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      await api.createEndpoint({ name: name || `${provider}-endpoint`, provider, targetUrl })
      setName('')
      onChange()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create endpoint')
    }
  }

  async function act(fn: () => Promise<unknown>) {
    setError(null)
    try {
      await fn()
      onChange()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Request failed')
    }
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/40">
      <header className="border-b border-slate-800 px-4 py-3">
        <h2 className="text-sm font-semibold">Endpoints</h2>
        <p className="text-xs text-slate-400">Point a provider at the ingest URL; HookBridge relays to your target.</p>
      </header>
      <ul className="divide-y divide-slate-800">
        {endpoints.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No endpoints yet.</li>}
        {endpoints.map((ep) => (
          <li key={ep.id} className="space-y-2 px-4 py-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${ep.isActive ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                <span className="font-medium text-slate-200">{ep.name}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">{ep.provider}</span>
              </div>
              <div className="flex gap-3">
                <button className="text-sky-400 hover:underline" onClick={() => act(() => api.sendTest(ep.id))}>Send test</button>
                <button className="text-slate-400 hover:underline" onClick={() => act(() => api.updateEndpoint(ep.id, { isActive: !ep.isActive }))}>
                  {ep.isActive ? 'Disable' : 'Enable'}
                </button>
                <button className="text-rose-400 hover:underline" onClick={() => confirm(`Delete ${ep.name} and its events?`) && act(() => api.deleteEndpoint(ep.id))}>
                  Delete
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
              <span className="w-12 shrink-0 font-sans text-slate-500">ingest</span>
              <span className="truncate">{ep.ingestUrl}</span>
              <Copy value={ep.ingestUrl} />
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
              <span className="w-12 shrink-0 font-sans text-slate-500">target</span>
              <span className="truncate">{ep.targetUrl}</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
              <span className="w-12 shrink-0 font-sans text-slate-500">secret</span>
              <span className="truncate">{revealed === ep.id ? ep.secret : '•'.repeat(24)}</span>
              <button className="shrink-0 text-[11px] text-sky-400 hover:underline" onClick={() => setRevealed(revealed === ep.id ? null : ep.id)}>
                {revealed === ep.id ? 'hide' : 'show'}
              </button>
              <Copy value={ep.secret} />
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={create} className="space-y-2 border-t border-slate-800 px-4 py-3">
        <div className="flex gap-2">
          <select value={provider} onChange={(e) => setProvider(e.target.value as 'razorpay' | 'github')} aria-label="Provider"
            className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs">
            <option value="razorpay">Razorpay</option>
            <option value="github">GitHub</option>
          </select>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (optional)" aria-label="Endpoint name"
            className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs" />
        </div>
        <div className="flex gap-2">
          <input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} required type="url" aria-label="Target URL"
            className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs" />
          <button className="rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400">Add</button>
        </div>
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      </form>
    </section>
  )
}
