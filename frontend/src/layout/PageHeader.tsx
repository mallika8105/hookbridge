import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function PageHeader({ icon: Icon, title, description, actions, children }: {
  icon: LucideIcon
  title: string
  description?: string
  actions?: ReactNode
  /** optional row under the title (tabs, filters) */
  children?: ReactNode
}) {
  return (
    <div className="border-b border-line bg-white px-8 pt-5">
      <div className="flex items-start justify-between gap-6 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-ink">{title}</h1>
            {description && <p className="truncate text-[13px] text-ink-2">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  )
}
