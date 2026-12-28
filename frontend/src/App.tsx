import { useEffect, useState } from 'react'
import { api, tokenStore, UNAUTHORIZED_EVENT } from './lib/api'
import type { User } from './lib/types'
import { Login } from './components/Login'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(Boolean(tokenStore.get()))

  useEffect(() => {
    if (!tokenStore.get()) return
    api
      .me()
      .then((r) => setUser(r.user))
      .catch(() => tokenStore.clear())
      .finally(() => setChecking(false))
  }, [])

  useEffect(() => {
    const onUnauthorized = () => {
      tokenStore.clear()
      setUser(null)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  if (checking) return <div className="flex h-full items-center justify-center text-slate-500">Loading…</div>
  if (!user) return <Login onAuthed={setUser} />

  return (
    <div className="p-8">
      <p>Signed in as {user.email}</p>
      <button className="mt-4 text-sky-400" onClick={() => { tokenStore.clear(); setUser(null) }}>Sign out</button>
    </div>
  )
}
