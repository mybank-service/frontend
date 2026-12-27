import { Link } from 'react-router-dom'
import { brand } from '../lib/brand'

/**
 * Pure fill geometric MyBank symbol: a brass coin settling into a layered teal passbook.
 * Mirrors Haedam's passbook + coin motif with zero strokes for crisp rendering down to 16px.
 */
export function BrandMark({ size = 24, mono = false }: { size?: number; mono?: boolean }) {
  const cover = mono ? 'currentColor' : '#153f38'
  const front = mono ? 'currentColor' : '#007c6e'
  const coin = mono ? 'currentColor' : '#e8ab3b'
  const clasp = mono ? 'currentColor' : '#f4f8f6'
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      {/* Back passbook cover */}
      <rect x="3" y="7.5" width="16" height="12.5" rx="3" fill={cover} opacity={mono ? 0.45 : 1} />
      {/* Brass coin tucked into the passbook pocket */}
      <circle cx="13.5" cy="8.2" r="4.6" fill={coin} />
      {/* Front wallet/passbook pocket */}
      <rect x="4.5" y="10.2" width="16.5" height="10.8" rx="3" fill={front} />
      {/* Subtle clasp pill on right edge */}
      <rect
        x="14.5"
        y="14.1"
        width="6.5"
        height="3"
        rx="1.5"
        fill={cover}
        opacity={mono ? 0.35 : 0.28}
      />
      <circle cx="16.2" cy="15.6" r="1.15" fill={clasp} />
    </svg>
  )
}

export default function BrandLogo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label={`${brand.name} 홈`}>
      <BrandMark size={28} />
      <span className="brand-wordmark">{brand.wordmark}</span>
    </Link>
  )
}
