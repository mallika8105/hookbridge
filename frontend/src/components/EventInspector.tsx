import { useEffect, useState } from 'react'
import { api, ApiError } from '../lib/api'
import type { DeliveryAttempt, EventDetail } from '../lib/types'
import { HttpStatus, StatusBadge } from './StatusBadge'

type Tab = 'payload' | 'headers' | 'attempts'

interface Props {
  eventId: number
  /** bumps whenever an SSE update for this event arrives, so the drawer refreshes itself */
  version: number
  onClose: () => void
}

export function EventInspector({ eventId, version, onClose }: Props) {
  const [data, setData] = useState<{ event: EventDetail; attempts: DeliveryAttempt[] } | null>(null)
  const [tab, setTab] = useState<Tab>('attempts')
  const [replaying, setReplaying] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    api.getEvent(eventId).then((r) => !cancelled && setData(r)).catch(() => !cancelled && setData(null))
    return () => { cancelled = true }
  }, [eventId, version])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function replay() {
    setReplaying(true)
    setMessage(null)
    try {
      await api.replay(eventId)
      setMessage('Replay queued — watch the attempts below.')
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Replay failed')
    } finally {
      setReplaying(false)
    }
  }

  const ev = data?.event
  const maxLatency = Math.max(1, ...(data?.attempts.map((a) => a.latency_ms) ?? [1]))
  const canReplay = ev && (ev.status === 'DLQ' || ev.status === 'RETRYING')

  return (
    <div className="fixed inset-0 z-20 flex justify-end bg-slate-950/60" onClick={onClose}>
      <aside role="dialog" aria-label={`Event ${eventId}`} onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-800 bg-slate-900 shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm text-slate-500">#{eventId}</span>
              {ev && <StatusBadge status={ev.status} />}
            </div>
            <h3 className="mt-1 truncate text-lg font-semibold">{ev?.event_type ?? ev?.rejection_reason ?? 'Loading…'}</h3>
            {ev && (
              <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                {ev.provider} · key {ev.idempotency_key ?? '—'} → {ev.target_url}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canReplay && (
              <button onClick={replay} disabled={replaying}
                className="rounded-md bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-60">
                {replaying ? 'Queuing…' : 'Replay'}
              </button>
            )}
            <button onClick={onClose} aria-label="Close" className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white">✕</button>
          </div>
        </header>
        {message && <p className="border-b border-slate-800 bg-slate-800/40 px-5 py-2 text-xs text-slate-300">{message}</p>}
        {ev?.rejection_reason && (
          <p className="border-b border-slate-800 bg-rose-500/10 px-5 py-2 text-xs text-rose-300">Rejected at ingestion: {ev.rejection_reason}</p>
        )}
        <nav className="flex gap-1 border-b border-slate-800 px-5 pt-2" role="tablist">
          {(['attempts', 'payload', 'headers'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`-mb-px border-b-2 px-3 py-2 text-xs capitalize ${tab === t ? 'border-sky-400 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
              {t}{t === 'attempts' && data ? ` (${data.attempts.length})` : ''}
            </button>
          ))}
        </nav>
        <div className="min-h-0 flex-1 overflow-auto p-5">
          {!data && <p className="text-sm text-slate-500">Loading…</p>}
          {data && tab === 'payload' && (
            <pre className="overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-300">
              {JSON.stringify(ev!.payload_json, null, 2)}
            </pre>
          )}
          {data && tab === 'headers' && (
            <table className="w-full font-mono text-[11px]">
              <tbody className="divide-y divide-slate-800">
                {Object.entries(ev!.headers_json).map(([k, v]) => (
                  <tr key={k}>
                    <td className="py-1.5 pr-4 align-top text-sky-300">{k}</td>
                    <td className="break-all py-1.5 text-slate-300">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data && tab === 'attempts' && (
            <ol className="space-y-3">
              {data.attempts.length === 0 && <li className="text-sm text-slate-500">No delivery attempts yet.</li>}
              {data.attempts.map((a) => (
                <li key={a.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-200">Attempt {a.attempt_number}</span>
                    <span className="text-slate-500">{new Date(a.attempted_at).toLocaleTimeString()}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <HttpStatus code={a.http_status} />
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div className={`h-full rounded-full ${a.http_status && a.http_status < 300 ? 'bg-emerald-400' : 'bg-rose-400'}`}
                        style={{ width: `${Math.max(4, (a.latency_ms / maxLatency) * 100)}%` }} />
                    </div>
                    <span className="w-16 text-right tabular-nums text-slate-300">{a.latency_ms} ms</span>
                  </div>
                  {(a.error_message || a.response_body) && (
                    <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-900 p-2 font-mono text-[10px] text-slate-400">
                      {a.error_message ?? a.response_body}
                    </pre>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  )
}
