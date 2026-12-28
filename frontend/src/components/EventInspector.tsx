import { useEffect, useState } from 'react'
import { RotateCcw, X, CircleAlert } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { useLive } from '../lib/live'
import type { DeliveryAttempt, EventDetail } from '../lib/types'
import { fmtDateTime, fmtMs, fmtTime } from '../lib/format'
import { HttpCode, StatusBadge } from './ui/StatusBadge'
import { Button } from './ui/Button'
import { CopyButton } from './ui/CopyButton'
import { ProviderMark } from './ProviderMark'

type Tab = 'attempts' | 'payload' | 'headers'

export function EventInspector({ eventId, onClose }: { eventId: number; onClose: () => void }) {
  const [data, setData] = useState<{ event: EventDetail; attempts: DeliveryAttempt[] } | null>(null)
  const [tab, setTab] = useState<Tab>('attempts')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useLive((u) => u.eventId === eventId && setVersion((v) => v + 1))

  useEffect(() => {
    let cancelled = false
    api.getEvent(eventId).then((r) => !cancelled && setData(r)).catch(() => !cancelled && setData(null))
    return () => { cancelled = true }
  }, [eventId, version])

  useEffect(() => setNotice(null), [eventId])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function replay() {
    setBusy(true)
    try {
      await api.replay(eventId)
      setNotice('Replay queued. New attempts will appear below as they happen.')
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Replay failed')
    } finally {
      setBusy(false)
    }
  }

  const ev = data?.event
  const maxLatency = Math.max(1, ...(data?.attempts.map((a) => a.latency_ms) ?? [1]))
  const canReplay = ev && (ev.status === 'DLQ' || ev.status === 'RETRYING')

  return (
    <aside role="dialog" aria-label={`Event #${eventId}`}
      className="fixed top-14 right-0 bottom-0 z-20 flex w-full max-w-[560px] flex-col border-l border-line bg-white shadow-[-12px_0_32px_rgba(0,0,0,0.08)]">
      <header className="border-b border-line px-6 pt-4 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13px] text-ink-2">
            <span className="font-mono">Event #{eventId}</span>
            {ev && <StatusBadge status={ev.status} />}
          </div>
          <div className="flex items-center gap-1.5">
            {canReplay && <Button size="sm" variant="primary" icon={RotateCcw} onClick={replay} disabled={busy}>{busy ? 'Queuing…' : 'Replay'}</Button>}
            <button onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-ink-3 hover:bg-canvas hover:text-ink"><X className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          {ev && <ProviderMark provider={ev.provider} />}
          <h2 className="truncate text-lg font-semibold text-ink">{ev?.event_type ?? ev?.rejection_reason ?? 'Loading…'}</h2>
        </div>
        {ev && (
          <dl className="mt-4 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
            <dt className="text-ink-2">Endpoint</dt><dd className="truncate text-ink">{ev.endpoint_name}</dd>
            <dt className="text-ink-2">Target</dt><dd className="truncate font-mono text-[12px] text-ink">{ev.target_url}</dd>
            <dt className="text-ink-2">Idempotency key</dt>
            <dd className="flex min-w-0 items-center gap-1 font-mono text-[12px] text-ink"><span className="truncate">{ev.idempotency_key ?? '—'}</span>{ev.idempotency_key && <CopyButton value={ev.idempotency_key} />}</dd>
            <dt className="text-ink-2">Received</dt><dd className="text-ink">{fmtDateTime(ev.created_at)}</dd>
          </dl>
        )}
      </header>

      {notice && <p className="border-b border-line bg-accent-soft px-6 py-2 text-[13px] text-accent">{notice}</p>}
      {ev?.rejection_reason && (
        <p className="flex items-center gap-2 border-b border-line bg-bad-soft px-6 py-2 text-[13px] text-bad">
          <CircleAlert className="h-4 w-4" /> Rejected at ingestion: <span className="font-mono">{ev.rejection_reason}</span>
        </p>
      )}

      <nav className="flex gap-5 border-b border-line px-6" role="tablist">
        {(['attempts', 'payload', 'headers'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`-mb-px border-b-2 py-2.5 text-[13px] font-medium capitalize ${tab === t ? 'border-ink text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}>
            {t}{t === 'attempts' && data ? <span className="ml-1.5 rounded-full bg-canvas px-1.5 text-[11px] text-ink-2">{data.attempts.length}</span> : null}
          </button>
        ))}
      </nav>

      <div className="scroll-thin min-h-0 flex-1 overflow-auto px-6 py-5">
        {!data && <p className="text-sm text-ink-2">Loading…</p>}

        {data && tab === 'attempts' && (
          data.attempts.length === 0 ? <p className="text-sm text-ink-2">No delivery attempts{ev?.status === 'REJECTED' ? ' — the request was rejected before queuing.' : ' yet.'}</p> : (
            <ol className="relative space-y-4 border-l border-line pl-5">
              {data.attempts.map((a) => {
                const ok = a.http_status !== null && a.http_status < 300
                return (
                  <li key={a.id} className="relative">
                    <span className={`absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${ok ? 'bg-good' : 'bg-bad'}`} />
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-medium text-ink">Attempt {a.attempt_number} <span className="ml-1.5"><HttpCode code={a.http_status} /></span></p>
                      <span className="text-[12px] text-ink-2 tabular-nums">{fmtTime(a.attempted_at)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-canvas">
                        <div className="h-full rounded-full bg-ink-3" style={{ width: `${Math.max(3, (a.latency_ms / maxLatency) * 100)}%` }} />
                      </div>
                      <span className="w-16 text-right text-[12px] text-ink-2 tabular-nums">{fmtMs(a.latency_ms)}</span>
                    </div>
                    {(a.error_message || a.response_body) && (
                      <pre className="mt-2 overflow-auto rounded-md border border-line bg-canvas px-2.5 py-1.5 font-mono text-[11.5px] break-all whitespace-pre-wrap text-ink-2">{a.error_message ?? a.response_body}</pre>
                    )}
                  </li>
                )
              })}
            </ol>
          )
        )}

        {data && tab === 'payload' && (
          <div className="relative">
            <div className="absolute top-2 right-2"><CopyButton value={JSON.stringify(ev!.payload_json, null, 2)} label="Copy payload" /></div>
            <pre className="overflow-auto rounded-md border border-line bg-canvas p-4 font-mono text-[12px] leading-relaxed text-ink">{JSON.stringify(ev!.payload_json, null, 2)}</pre>
          </div>
        )}

        {data && tab === 'headers' && (
          <table className="w-full text-[12.5px]">
            <tbody>
              {Object.entries(ev!.headers_json).sort().map(([k, v]) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <td className="py-2 pr-4 align-top font-mono whitespace-nowrap text-ink-2">{k}</td>
                  <td className="py-2 font-mono break-all text-ink">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </aside>
  )
}
