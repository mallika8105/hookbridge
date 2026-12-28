export function Logo({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#2f6fdb" />
      <path d="M8.5 21.5c0-5.2 3.4-9 7.5-9s7.5 3.8 7.5 9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <circle cx="8.5" cy="21.5" r="2.4" fill="#fff" />
      <circle cx="23.5" cy="21.5" r="2.4" fill="#fff" />
    </svg>
  )
}
