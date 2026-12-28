import { lazy, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { api, tokenStore, UNAUTHORIZED_EVENT } from './lib/api'
import type { User } from './lib/types'
import { Login } from './components/Login'
import { AppShell } from './layout/AppShell'
// Route-level code splitting: the charting library only loads with the Overview page.
const Overview = lazy(() => import('./pages/Overview').then((m) => ({ default: m.Overview })))
const Events = lazy(() => import('./pages/Events').then((m) => ({ default: m.Events })))
const Endpoints = lazy(() => import('./pages/Endpoints').then((m) => ({ default: m.Endpoints })))
const DeadLetter = lazy(() => import('./pages/DeadLetter').then((m) => ({ default: m.DeadLetter })))
const Simulator = lazy(() => import('./pages/Simulator').then((m) => ({ default: m.Simulator })))

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(Boolean(tokenStore.get()))

  useEffect(() => {
    if (!tokenStore.get()) return
    api.me().then((r) => setUser(r.user)).catch(() => tokenStore.clear()).finally(() => setChecking(false))
  }, [])

  useEffect(() => {
    const onUnauthorized = () => { tokenStore.clear(); setUser(null) }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  if (checking) return <div className="flex h-full items-center justify-center text-sm text-ink-2">Loading…</div>
  if (!user) return <Login onAuthed={setUser} />

  const signOut = () => { tokenStore.clear(); setUser(null) }
  return (
    <Routes>
      <Route element={<AppShell user={user} onSignOut={signOut} />}>
        <Route index element={<Overview />} />
        <Route path="events" element={<Events />} />
        <Route path="endpoints" element={<Endpoints />} />
        <Route path="dead-letter" element={<DeadLetter />} />
        <Route path="simulator" element={<Simulator />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
