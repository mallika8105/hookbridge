import { Suspense, useState } from 'react'
import { Outlet } from 'react-router'
import type { User } from '../lib/types'
import { LiveProvider } from '../lib/live'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { NewEndpointDialog } from '../components/NewEndpointDialog'
import { ConfirmProvider } from '../components/ui/Confirm'

export function AppShell({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [creating, setCreating] = useState(false)
  return (
    <LiveProvider>
      <ConfirmProvider>
      <div className="flex h-full flex-col">
        <Topbar user={user} onSignOut={onSignOut} onNewEndpoint={() => setCreating(true)} />
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <main className="scroll-thin min-w-0 flex-1 overflow-auto bg-white">
            <Suspense fallback={<div className="p-8 text-sm text-ink-2">Loading…</div>}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
      {creating && <NewEndpointDialog onClose={() => setCreating(false)} onCreated={() => window.dispatchEvent(new Event('hookbridge:endpoints-changed'))} />}
      </ConfirmProvider>
    </LiveProvider>
  )
}
