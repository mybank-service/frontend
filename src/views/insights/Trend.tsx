import { useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { money } from './shared'

const ticks = [0, 1, 2, 3, 4]

function daily(values: number[]) {
  return values.map((v, i) => v - (values[i - 1] ?? 0))
}

export default function Trend({
  current,
  previous,
  skipped,
  month,
}: {
  current: number[]
  previous?: number[]
  /** 지난달 내역이 있어도 비교하지 않은 이유 */
  skipped?: string
  month: number
}) {
  const [bars, setBars] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const now = bars ? daily(current) : current
  const before = previous && (bars ? daily(previous) : previous)
  const count = now.length
  const total = current[count - 1]
  const delta = total - (previous?.at(-1) ?? 0)
  const max = Math.max(...now, ...(before ?? []), 1)
  const unit = 10 ** Math.floor(Math.log10(max / 4))
  const step = Math.max(1, Math.ceil(max / (4 * unit)) * unit)
  const x = (i: number) => (bars ? (i + 0.5) / count : i / Math.max(count - 1, 1)) * 600
  const y = (v: number) => 180 - (180 * v) / (step * 4)
  const line = (values: number[]) =>
    values.reduce((path, v, i) => {
      if (!i) return 'M0 ' + y(v)
      const mid = (x(i) + x(i - 1)) / 2
      return (
        path +
        ' C' +
        mid +
        ' ' +
        y(values[i - 1]) +
        ' ' +
        mid +
        ' ' +
        y(v) +
        ' ' +
        x(i) +
        ' ' +
        y(v)
      )
    }, '')
  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = (e.clientX - rect.left) / rect.width
    const day = bars ? Math.floor(ratio * count) : Math.round(ratio * (count - 1))
    setHover(Math.max(0, Math.min(count - 1, day)))
  }
  function move(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      setHover(null)
      return
    }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    setHover(
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? count - 1
          : Math.max(
              0,
              Math.min(count - 1, (hover ?? count - 1) + (e.key === 'ArrowRight' ? 1 : -1)),
            ),
    )
  }
  return (
    <section className="mb-panel trend">
      <div className="mb-between">
        <h2>{month}월 총 지출</h2>
        <div className="segmented">
          {['누적', '일별'].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={bars === !!i}
              onClick={() => {
                setBars(!!i)
                setHover(null)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <strong className="grand-total">
        {total.toLocaleString('ko-KR')}
        <span>원</span>
      </strong>
      <div className="mb-between trend-sub">
        <p>
          {previous ? (
            <>
              {delta === 0 ? '지난달 같은 기간과' : '지난달 같은 기간보다'}{' '}
              <b className={delta > 0 ? 'up' : ''}>
                {delta !== 0 && money(Math.abs(delta))}{' '}
                {delta > 0 ? '더 썼어요' : delta < 0 ? '덜 썼어요' : '같아요'}
              </b>
            </>
          ) : (
            (skipped ?? '지난달 내역이 없어 이번 달만 표시해요')
          )}
        </p>
        <div className="plot-key">
          <span>이번 달</span>
          {previous && <span>지난달</span>}
        </div>
      </div>
      <div className="plot-frame">
        <div
          className="plot"
          tabIndex={0}
          role="slider"
          aria-label={(bars ? '일별' : '누적') + ' 지출 날짜'}
          aria-valuemin={1}
          aria-valuemax={count}
          aria-valuenow={(hover ?? count - 1) + 1}
          aria-valuetext={
            (hover ?? count - 1) +
            1 +
            '일 ' +
            money(now[hover ?? count - 1]) +
            (before ? ' 지난달 ' + money(before[hover ?? count - 1]) : '')
          }
          onKeyDown={move}
          onBlur={() => setHover(null)}
          onPointerLeave={() => setHover(null)}
          onPointerMove={point}
          onPointerDown={point}
        >
          {ticks.map((i) => (
            <div key={i} className="plot-grid" style={{ bottom: i * 25 + '%' }}>
              <span>
                {i * step >= 100000000
                  ? (i * step) / 100000000 + '억'
                  : i * step >= 10000
                    ? (i * step) / 10000 + '만'
                    : (i * step).toLocaleString('ko-KR')}
              </span>
            </div>
          ))}
          {[...[1, 7, 14, 21].filter((n) => n < count - 2), count].map((n) => (
            <span key={n} className="x-label" style={{ left: x(n - 1) / 6 + '%' }}>
              {n}일
            </span>
          ))}
          <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="tealArea" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="var(--plot)" stopOpacity=".21" />
                <stop offset="1" stopColor="var(--plot)" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {bars ? (
              now.map((v, i) => (
                <g key={i}>
                  {before && (
                    <rect
                      x={x(i) - 7}
                      y={y(before[i])}
                      width="7"
                      height={180 - y(before[i])}
                      rx="2"
                      fill="var(--compare)"
                    />
                  )}
                  <rect
                    x={x(i) - (before ? 0 : 5)}
                    y={y(v)}
                    width={before ? 7 : 10}
                    height={180 - y(v)}
                    rx="2"
                    fill="var(--plot)"
                  />
                </g>
              ))
            ) : (
              <>
                <path d={line(now) + ' L600 180 H0 Z'} fill="url(#tealArea)" />
                {before && (
                  <path
                    d={line(before)}
                    stroke="var(--compare)"
                    strokeWidth="2.3"
                    strokeDasharray="5 6"
                    fill="none"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                <path
                  d={line(now)}
                  stroke="var(--plot)"
                  strokeWidth="3.2"
                  fill="none"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
          </svg>
          {!bars && (
            <i
              className="plot-marker"
              style={{
                top: y(now[hover ?? count - 1]) / 1.8 + '%',
                left: x(hover ?? count - 1) / 6 + '%',
              }}
            />
          )}
          {hover !== null && (
            <>
              <div className="plot-guide" style={{ left: x(hover) / 6 + '%' }} />
              <div
                className="plot-tooltip"
                style={{ left: 'clamp(75px,' + x(hover) / 6 + '%,100% - 75px)' }}
              >
                {month}월 {hover + 1}일 · {bars ? '일별' : '누적'}
                <strong>{money(now[hover])}</strong>
                {before && <>지난달 {money(before[hover])}</>}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
