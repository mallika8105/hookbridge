import type { Provider } from '../lib/types'

/** Neutral monogram tiles: we name the provider without using its logo. */
export function ProviderMark({ provider }: { provider: Provider }) {
  const style = provider === 'razorpay' ? 'bg-[#eef3ff] text-[#2f55c7]' : 'bg-[#f1f1f2] text-[#2b2c30]'
  return (
    <span title={provider === 'razorpay' ? 'Razorpay' : 'GitHub'}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold ${style}`}>
      {provider === 'razorpay' ? 'RZ' : 'GH'}
    </span>
  )
}
