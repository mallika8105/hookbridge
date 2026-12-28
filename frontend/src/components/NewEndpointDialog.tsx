import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import type { Provider } from '../lib/types'
import { Dialog } from './ui/Dialog'
import { Button } from './ui/Button'
import { Field, Input, Select } from './ui/Field'

export function NewEndpointDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [provider, setProvider] = useState<Provider>('razorpay')
  const [name, setName] = useState('')
  const [targetUrl, setTargetUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.meta().then((m) => setTargetUrl((t) => t || (m.mockTargetUrl ?? ''))).catch(() => {})
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.createEndpoint({ name: name.trim() || `${provider}-endpoint`, provider, targetUrl })
      onCreated()
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create endpoint')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title="New endpoint" description="HookBridge gives you an ingest URL and signing secret. Point the provider at it, and we relay each event to your target." onClose={onClose}
      footer={<>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" type="submit" form="new-endpoint" disabled={busy}>{busy ? 'Creating…' : 'Create endpoint'}</Button>
      </>}>
      <form id="new-endpoint" onSubmit={submit} className="space-y-4">
        <Field label="Provider" htmlFor="ep-provider">
          <Select id="ep-provider" value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
            <option value="razorpay">Razorpay</option>
            <option value="github">GitHub</option>
          </Select>
        </Field>
        <Field label="Name" htmlFor="ep-name" hint="Shown in tables and filters.">
          <Input id="ep-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={`${provider}-payments`} autoFocus />
        </Field>
        <Field label="Target URL" htmlFor="ep-target" hint="Your service. The built-in mock target is prefilled for testing.">
          <Input id="ep-target" type="url" required value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} className="font-mono text-[13px]" />
        </Field>
        {error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-[13px] text-bad">{error}</p>}
      </form>
    </Dialog>
  )
}
