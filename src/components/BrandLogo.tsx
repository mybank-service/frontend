import { Link } from 'react-router-dom'
import { brand } from '../lib/brand'

/**
 * Official brand emblem: the mascot Haedam (해담) holding the teal passbook and brass coin.
 */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <img
      className="brand-mark"
      src="/brand/haedam-badge.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      decoding="sync"
      draggable={false}
    />
  )
}

export default function BrandLogo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label={`${brand.name} 홈`}>
      <BrandMark size={38} />
      <span className="brand-wordmark">{brand.wordmark}</span>
    </Link>
  )
}
