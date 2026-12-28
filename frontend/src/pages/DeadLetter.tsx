import { useState } from 'react'
import { Inbox, RotateCcw, Info } from 'lucide-react'
import { api } from '../lib/api'
import { PageHeader } from '../layout/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { EventsTable } from '../components/EventsTable'
import { EventInspector } from '../components/EventInspector'
import { useEventList } from '../hooks/useEventList'
import { useConfirm } from '../components/ui/Confirm'

export function DeadLetter() {
  const { events, hasMore, loadMore, flashIds, reload } = useEventList({ status: 'DLQ' })
  const [selected, setSelected] = useState<number | null>(null)
  const [busy, setBusy] = useState<number | 'all' | null>(null)
  const confirm = useConfirm()

  const replay = async (id: number) => {
    setBusy(id)
    await api.replay(id).catch(() => {})
    setBusy(null)
  }
  const replayAll = async () => {
    if (!events?.length) return
    const ok = await confirm({
      title: `Replay ${events.length} events?`,
      body: 'Each event gets a fresh set of 5 delivery attempts. Make sure the target is healthy first, or they will land here again.',
      confirmLabel: 'Replay all',
    })
    if (!ok) return
    setBusy('all')
    for (const e of events) await api.replay(e.id).catch(() => {})
    setBusy(null)
    reload()
  }

  return (
    <>
      <PageHeader icon={Inbox} title="Dead-letter queue" description="Events that failed every retry. Fix the target, then replay them."
        actions={<Button variant="primary" icon={RotateCcw} onClick={replayAll} disabled={!events?.length || busy !== null}>{busy === 'all' ? 'Replaying…' : 'Replay all'}</Button>} />
      <div className="space-y-4 px-8 py-6">
        <div className="flex items-start gap-3 rounded-lg border border-line bg-canvas px-4 py-3 text-[13px] text-ink-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" />
          <p>An event lands here after <span className="font-medium text-ink">5 attempts</span> with exponential backoff (2s, 4s, 8s, 16s), or right away if the target answers with a 4xx other than 408/429. A replay gives it a fresh set of retries, and attempt numbers keep counting.</p>
        </div>
        <Card className="overflow-hidden">
          <EventsTable events={events} selectedId={selected} onSelect={setSelected} flashIds={flashIds}
            emptyIcon={Inbox} emptyTitle="The dead-letter queue is empty" emptyHint="Every accepted event was delivered or is still being retried."
            action={(e) => <Button size="sm" icon={RotateCcw} onClick={() => replay(e.id)} disabled={busy !== null}>{busy === e.id ? 'Queuing…' : 'Replay'}</Button>} />
          {hasMore && <div className="border-t border-line p-3 text-center"><Button size="sm" onClick={loadMore}>Load more</Button></div>}
        </Card>
      </div>
      {selected !== null && <EventInspector eventId={selected} onClose={() => setSelected(null)} />}
    </>
  )
}
