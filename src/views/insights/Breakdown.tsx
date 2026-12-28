import { useState } from 'react'
import { Link } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import { categories, type Category, type Expense, type summarize } from '../../lib/spending'
import { colors, money } from './shared'

const icons = {
  식비: 'food',
  쇼핑: 'bag',
  교통: 'bus',
  카페: 'coffee',
  생활: 'home',
  기타: 'layers',
}
type Summary = ReturnType<typeof summarize>
function More({ to }: { to: string }) {
  return (
    <Link className="mb-more" to={to}>
      전체보기 <AppIcon name="chevron" size={14} />
    </Link>
  )
}
export function Breakdown({
  summary,
  home,
  filter,
  onFilter,
}: {
  summary: Summary
  home: boolean
  filter?: Category
  onFilter: (category: Category) => void
}) {
  const [hover, setHover] = useState<Category>()
  const { total, breakdown } = summary
  const focused = hover ?? filter
  const center = breakdown.find((x) => x.category === focused) ?? breakdown[0]
  const percent = (n: number) =>
    ((n / total) * 100).toLocaleString('ko-KR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }) + '%'
  const parts = breakdown.filter((x) => x.amount > 0)
  return (
    <section className="mb-panel breakdown">
      <div className="mb-between">
        <h2>카테고리별 지출</h2>
        {home && <More to="/spending" />}
      </div>
      <div className="distribution">
        <div className="donut">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            {parts.map(({ category, amount }, i) => {
              const start = (parts.slice(0, i).reduce((n, r) => n + r.amount, 0) / total) * 100
              const arc = (amount / total) * 100
              const gap = parts.length === 1 ? 0 : Math.min(arc / 2, 0.65)
              return (
                <circle
                  cx="100"
                  cy="100"
                  r="84"
                  pathLength="100"
                  key={category}
                  fill="none"
                  stroke={colors[category]}
                  strokeWidth={focused === category ? 30 : 24}
                  opacity={focused && focused !== category ? 0.4 : 1}
                  strokeDasharray={parts.length === 1 ? undefined : arc - gap + ' 100'}
                  strokeDashoffset={-start - gap / 2}
                />
              )
            })}
          </svg>
          <div>
            <span>{center.category}</span>
            <strong>{Math.round((center.amount / total) * 100)}%</strong>
          </div>
        </div>
        <div className="category-rows">
          {parts.map(({ category, amount }) => (
            <button
              key={category}
              onMouseEnter={() => setHover(category)}
              onMouseLeave={() => setHover(undefined)}
              onFocus={() => setHover(category)}
              onBlur={() => setHover(undefined)}
              onClick={() => onFilter(category)}
              aria-pressed={filter === category}
            >
              <i style={{ background: colors[category] }} />
              {category}
              <span>{percent(amount)}</span>
              <b>{money(amount)}</b>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
export function Ledger({
  rows,
  month,
  full,
  filter,
  onFilter,
  onFix,
}: {
  rows: Expense[]
  month: number
  full: boolean
  filter?: Category
  onFilter: (cat?: Category) => void
  /** 은행 내역이면 가게 분류를 고칠 수 있다. */
  onFix?: (merchant: string, category: Category) => void
}) {
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(12)
  const visible = rows
    .filter(
      (row) =>
        (!filter || row.category === filter) &&
        row.merchant.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.day - a.day)
  const unsorted = rows.filter((row) => row.unsorted)
  return (
    <section className="mb-panel ledger">
      <div className="mb-between">
        <h2>{full ? '지출 내역' : '최근 지출'}</h2>
        {full ? (
          <span className="mb-note">
            {visible.length}건 · {money(visible.reduce((n, r) => n + r.amount, 0))}
          </span>
        ) : (
          <More to="/spending#ledger" />
        )}
      </div>
      {full && (
        <div className="expense-filter" id="ledger">
          <label>
            <AppIcon name="search" />
            <input
              value={query}
              aria-label="항목 검색"
              placeholder="항목 검색"
              onChange={(e) => {
                setQuery(e.target.value)
                setShown(12)
              }}
            />
          </label>
          <select
            aria-label="카테고리"
            value={filter ?? ''}
            onChange={(e) => {
              onFilter((e.target.value as Category) || undefined)
              setShown(12)
            }}
          >
            <option value="">전체 카테고리</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      )}
      {full && onFix && (
        <p className="mb-note">
          {unsorted.length > 0 &&
            '분류하지 못한 ' +
              unsorted.length +
              '건(' +
              money(unsorted.reduce((n, r) => n + r.amount, 0)) +
              ')은 기타로 뒀어요. '}
          분류를 고치면 이름이 같은 거래에 모두 적용돼요.
        </p>
      )}
      {visible.slice(0, full ? shown : 4).map((row) => (
        <div className="transaction" key={row.id}>
          <span
            style={{
              backgroundColor: colors[row.category] + '20',
              color: 'color-mix(in srgb,' + colors[row.category] + ' 75%, #162838)',
            }}
          >
            <AppIcon name={icons[row.category]} size={20} />
          </span>
          <div>
            <b>{row.merchant}</b>
            <small>
              {month}월 {row.id.startsWith('manual-') ? '합계' : row.day + '일'}
              {onFix && (row.account ? ' · 계좌' : ' · 카드')}
              {full && onFix && !row.id.startsWith('manual-') ? (
                <select
                  className="fix-category"
                  aria-label={row.merchant + ' 분류'}
                  value={row.category}
                  onChange={(e) => onFix(row.merchant, e.target.value as Category)}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              ) : (
                ' · ' + row.category
              )}
            </small>
          </div>
          <strong>{money(row.amount)}</strong>
        </div>
      ))}
      {!visible.length && <p className="mb-note">조건에 맞는 지출 내역이 없어요.</p>}
      {full && visible.length > shown && (
        <button className="mb-soft" onClick={() => setShown((n) => n + 12)}>
          내역 더 보기
        </button>
      )}
    </section>
  )
}
