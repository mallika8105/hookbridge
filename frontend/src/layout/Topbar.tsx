import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Plus, Search, LogOut, ChevronDown } from 'lucide-react'
import type { User } from '../lib/types'
import { useLive } from '../lib/live'
import { Logo } from './Logo'

export function Topbar({ user, onSignOut, onNewEndpoint }: { user: User; onSignOut: () => void; onNewEndpoint: () => void }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [menu, setMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const stream = useLive()

  useEffect(() => {
    const close = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    navigate(q.trim() ? `/events?q=${encodeURIComponent(q.trim())}` : '/events')
  }

  const initials = user.email.slice(0, 2).toUpperCase()

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-black/30 bg-chrome px-4">
      <div className="flex w-56 items-center gap-2.5">
        <Logo />
        <span className="text-[15px] font-semibold tracking-tight text-chrome-ink">HookBridge</span>
      </div>
      <button onClick={onNewEndpoint}
        className="flex h-8 items-center gap-1.5 rounded-full border border-chrome-3 bg-chrome-2 pr-3.5 pl-2 text-sm font-medium text-chrome-ink hover:bg-chrome-3">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent"><Plus className="h-3.5 w-3.5 text-white" strokeWidth={2.5} /></span>
        New endpoint
      </button>

      <form onSubmit={submit} className="mx-auto w-full max-w-xl" role="search">
        <label className="flex h-8 items-center gap-2 rounded-full border border-chrome-3 bg-chrome-2 px-3.5 text-chrome-ink-2 focus-within:border-[#55565b] focus-within:bg-chrome-3">
          <Search className="h-4 w-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events by ID, idempotency key or type"
            aria-label="Search events" className="w-full bg-transparent text-sm text-chrome-ink outline-none placeholder:text-chrome-ink-2" />
        </label>
      </form>

      <span title="Live updates via Server-Sent Events"
        className="flex items-center gap-1.5 text-[12px] text-chrome-ink-2">
        <span className={`h-1.5 w-1.5 rounded-full ${stream === 'live' ? 'bg-[#3ec25a]' : 'bg-[#f5b335]'}`} />
        {stream === 'live' ? 'Live' : stream === 'connecting' ? 'Connecting' : 'Reconnecting'}
      </span>

      <div className="relative" ref={menuRef}>
        <button onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}
          className="flex items-center gap-1 rounded-full p-0.5 pr-1.5 hover:bg-chrome-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e7d9c8] text-[11px] font-semibold text-[#5b4636]">{initials}</span>
          <ChevronDown className="h-3.5 w-3.5 text-chrome-ink-2" />
        </button>
        {menu && (
          <div role="menu" className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-lg border border-line bg-white py-1 shadow-[0_12px_32px_rgba(0,0,0,0.16)]">
            <div className="border-b border-line px-3 py-2.5">
              <p className="text-[12px] text-ink-2">Signed in as</p>
              <p className="truncate text-sm font-medium text-ink">{user.email}</p>
            </div>
            <button role="menuitem" onClick={onSignOut} className="flex w-full items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-canvas">
              <LogOut className="h-4 w-4 text-ink-2" /> Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
