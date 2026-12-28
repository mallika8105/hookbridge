/** Shared tooltip body: values in text ink, colored swatch carries identity. */
export function TooltipBox({ title, rows, footer }: {
  title: string
  rows: { label: string; value: string; color?: string }[]
  footer?: string
}) {
  return (
    <div className="min-w-44 rounded-md border border-line bg-white px-3 py-2 text-[12px] shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
      <p className="mb-1.5 font-medium text-ink">{title}</p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-2">
              {r.color && <span className="h-2 w-2 rounded-sm" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className="font-medium text-ink tabular-nums">{r.value}</span>
          </li>
        ))}
      </ul>
      {footer && <p className="mt-1.5 border-t border-line pt-1.5 text-ink-2">{footer}</p>}
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
          {i.value && <span className="font-medium text-ink tabular-nums">{i.value}</span>}
        </li>
      ))}
    </ul>
  )
}

export const AXIS = { stroke: '#9ca0a6', fontSize: 11, tickLine: false, axisLine: false } as const
export const GRID = '#efedec'
