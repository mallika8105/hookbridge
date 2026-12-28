import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Webhook, Plus, Send, Eye, EyeOff, Power, RefreshCw, Trash2, ArrowUpRight } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { Endpoint } from '../lib/types'
import { fmtDateTime } from '../lib/format'
import { PageHeader } from '../layout/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { CopyButton } from '../components/ui/CopyButton'
import { Empty, Skeleton } from '../components/ui/Empty'
import { ProviderMark } from '../components/ProviderMark'
import { NewEndpointDialog } from '../components/NewEndpointDialog'
import { useConfirm } from '../components/ui/Confirm'

function Row({ label, value, mono = true, secret }: { label: string; value: string; mono?: boolean; secret?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="grid grid-cols-[96px_1fr_auto] items-center gap-3 py-1.5">
      <span className="text-[13px] text-ink-2">{label}</span>
      <span className={`truncate text-[13px] text-ink ${mono ? 'font-mono text-[12.5px]' : ''}`}>{secret && !show ? '•'.repeat(32) : value}</span>
      <span className="flex items-center">
        {secret && (
          <button onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide secret' : 'Show secret'} className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-3 hover:bg-canvas hover:text-ink">
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        )}
        <CopyButton value={value} label={`Copy ${label.toLowerCase()}`} />
      </span>
    </div>
  )
}

export function Endpoints() {
  const [endpoints, setEndpoints] = useState<Endpoint[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(null)
  const confirm = useConfirm()

  const load = () => api.listEndpoints().then((r) => setEndpoints(r.endpoints)).catch(() => setEndpoints([]))
  useEffect(() => {
    load()
    const onChange = () => load()
    window.addEventListener('hookbridge:endpoints-changed', onChange)
    return () => window.removeEventListener('hookbridge:endpoints-changed', onChange)
  }, [])

  const act = async (id: number, fn: () => Promise<unknown>, text?: string) => {
    try {
      await fn()
      if (text) setNotice({ id, text })
      load()
    } catch (err) {
      setNotice({ id, text: err instanceof ApiError ? err.message : 'Request failed' })
    }
  }

  return (
    <>
      <PageHeader icon={Webhook} title="Endpoints" description="Each endpoint has its own ingest URL, signing secret and delivery target"
        actions={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>New endpoint</Button>} />
      <div className="space-y-4 px-8 py-6">
        {endpoints === null && <Skeleton className="h-40 rounded-lg" />}
        {endpoints?.length === 0 && (
          <Card><Empty icon={Webhook} title="No endpoints yet">Create one to get an ingest URL and signing secret.</Empty></Card>
        )}
        {endpoints?.map((ep) => (
          <Card key={ep.id}>
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <ProviderMark provider={ep.provider} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-[15px] font-medium text-ink">{ep.name}</h2>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${ep.isActive ? 'bg-good-soft text-good' : 'bg-canvas text-ink-2 ring-1 ring-line ring-inset'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${ep.isActive ? 'bg-good' : 'bg-ink-3'}`} />{ep.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-[12px] text-ink-2">{ep.provider === 'razorpay' ? 'Razorpay' : 'GitHub'} · created {fmtDateTime(ep.createdAt)}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button size="sm" icon={Send} onClick={() => act(ep.id, () => api.sendTest(ep.id), 'Signed test event sent. Watch it on the Events page.')} disabled={!ep.isActive}>Send test event</Button>
                <Button size="sm" variant="ghost" icon={Power} onClick={() => act(ep.id, () => api.updateEndpoint(ep.id, { isActive: !ep.isActive }))}>{ep.isActive ? 'Disable' : 'Enable'}</Button>
                <Button size="sm" variant="ghost" icon={RefreshCw}
                  onClick={async () => (await confirm({ title: 'Rotate signing secret?', body: <>Requests signed with the current secret will be rejected with <span className="font-mono">401</span> as soon as you rotate. Update the secret at {ep.provider === 'razorpay' ? 'Razorpay' : 'GitHub'} right after.</>, confirmLabel: 'Rotate secret', danger: true }))
                    && act(ep.id, () => api.updateEndpoint(ep.id, { rotateSecret: true }), 'Secret rotated. Update it at the provider.')}>Rotate secret</Button>
                <Button size="sm" variant="ghost" icon={Trash2} className="hover:!text-bad"
                  onClick={async () => (await confirm({ title: `Delete ${ep.name}?`, body: 'The ingest URL stops working immediately, and every event and delivery attempt recorded for this endpoint is deleted. This cannot be undone.', confirmLabel: 'Delete endpoint', danger: true }))
                    && act(ep.id, () => api.deleteEndpoint(ep.id))}>Delete</Button>
              </div>
            </div>
            <div className="px-5 py-2.5">
              <Row label="Ingest URL" value={ep.ingestUrl} />
              <Row label="Signing secret" value={ep.secret} secret />
              <Row label="Delivers to" value={ep.targetUrl} />
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-2.5 text-[13px]">
              <span className={notice?.id === ep.id ? 'text-ink' : 'text-ink-2'}>
                {notice?.id === ep.id ? notice.text : `Signature header: ${ep.provider === 'razorpay' ? 'X-Razorpay-Signature' : 'X-Hub-Signature-256'}`}
              </span>
              <Link to={`/events?endpoint=${ep.id}`} className="flex items-center gap-1 text-ink-2 hover:text-ink">View events <ArrowUpRight className="h-3.5 w-3.5" /></Link>
            </div>
          </Card>
        ))}
      </div>
      {creating && <NewEndpointDialog onClose={() => setCreating(false)} onCreated={load} />}
    </>
  )
}
