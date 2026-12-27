import { Link } from 'react-router-dom'
import { brand } from '../lib/brand'

/**
 * Pure fill geometric MyBank symbol: two balanced pillars cradling a brass coin above a middle step.
 * Reads subtly as "M" (vault pillars + coin) with zero strokes for crisp rendering down to 16px.
 */
export function BrandMark({ size = 24, mono = false }: { size?: number; mono?: boolean }) {
  const pillar = mono ? 'currentColor' : '#153f38'
  const middle = mono ? 'currentColor' : '#007c6e'
  const coin = mono ? 'currentColor' : '#e8ab3b'
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect x="3" y="6" width="5" height="15" rx="2.5" fill={pillar} />
      <rect x="9.5" y="11.5" width="5" height="9.5" rx="2.5" fill={middle} />
      <rect x="16" y="6" width="5" height="15" rx="2.5" fill={pillar} />
      <circle cx="12" cy="6.6" r="2.6" fill={coin} />
    </svg>
  )
}

export default function BrandLogo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label={`${brand.name} 홈`}>
      <BrandMark size={26} />
      <span className="brand-wordmark">
        {brand.wordmark}
        <span className="brand-dot" aria-hidden="true">
          .
        </span>
      </span>
    </Link>
  )
}
