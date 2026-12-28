import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Dialog } from './Dialog'
import { Button } from './Button'

interface Options {
  title: string
  body: ReactNode
  confirmLabel: string
  danger?: boolean
}

const Ctx = createContext<(o: Options) => Promise<boolean>>(() => Promise.resolve(false))

/** In-app replacement for window.confirm: `if (await confirm({...})) doIt()` */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(Options & { resolve: (v: boolean) => void }) | null>(null)

  const confirm = useCallback((o: Options) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), [])
  const close = (v: boolean) => {
    state?.resolve(v)
    setState(null)
  }

  return (
    <Ctx.Provider value={confirm}>
      {children}
      {state && (
        <Dialog title={state.title} onClose={() => close(false)}
          footer={<>
            <Button onClick={() => close(false)}>Cancel</Button>
            <Button variant={state.danger ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>{state.confirmLabel}</Button>
          </>}>
          <div className="text-sm text-ink-2">{state.body}</div>
        </Dialog>
      )}
    </Ctx.Provider>
  )
}

export const useConfirm = () => useContext(Ctx)
