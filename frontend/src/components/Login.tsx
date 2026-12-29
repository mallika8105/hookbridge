import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { api, ApiError, tokenStore } from '../lib/api'
import type { User } from '../lib/types'
import { Logo } from '../layout/Logo'
import { Button } from './ui/Button'
import { Field, Input } from './ui/Field'

export function Login({ onAuthed }: { onAuthed: (u: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = mode === 'login' ? await api.login(email, password) : await api.register(email, password)
      tokenStore.set(res.token)
      onAuthed(res.user)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-canvas">
      <header className="flex items-center gap-2.5 px-8 py-6">
        <Logo />
        <span className="text-[15px] font-semibold tracking-tight">HookBridge</span>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[8vh]">
        <div className="w-full max-w-[400px]">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{mode === 'login' ? 'Sign in' : 'Create your account'}</h1>
          <p className="mt-1.5 text-sm text-ink-2">
            {mode === 'login' ? 'Inspect, retry and replay your webhook deliveries.' : 'Get an ingest URL and start relaying webhooks in a minute.'}
          </p>
          <form onSubmit={submit} className="mt-6 space-y-4 rounded-lg border border-line bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <Field label="Email" htmlFor="email">
              <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9" />
            </Field>
            <Field label="Password" htmlFor="password" hint={mode === 'register' ? 'At least 8 characters.' : undefined}>
              <div className="relative">
                <Input id="password" type={showPassword ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="h-9 pr-10" />
                <button type="button" onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-md text-ink-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            {error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-[13px] text-bad">{error}</p>}
            <Button type="submit" variant="primary" disabled={busy} className="h-9 w-full">
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </Button>
          </form>
          <p className="mt-5 text-center text-[13px] text-ink-2">
            {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button type="button" className="font-medium text-accent hover:underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); setShowPassword(false) }}>
              {mode === 'login' ? 'Create one' : 'Sign in'}
            </button>
          </p>
        </div>
      </main>
    </div>
  )
}
