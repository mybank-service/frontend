import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { categories, samples, summarize, rankCards } from '../../lib/spending'
import AppIcon from '../../components/AppIcon'
import { Breakdown, Ledger } from './Breakdown'
import { Cards, Pick } from './Recommendations'
import DataSource, { type Data } from './DataSource'
import Trend from './Trend'
import { money, monthTitles } from './shared'
import { habits } from '../../lib/habits'
import { monthLength, periodDays, shiftMonth } from '../../lib/period'
import { averageCandidates, judge, monthCandidates, type Current } from '../../lib/recommend'

const latest = (data: Data) => Object.keys(data).sort().at(-1)!
export function useReport() {
  const [data, setData] = useState(samples)
  const [monthKey, setMonth] = useState(latest(samples))
  const [assumed, setAssumed] = useState<number>()
  const [average, setAverage] = useState(true)
  const [current, setCurrent] = useState<Current>()
  function select(key: string) {
    setMonth(key)
    setAssumed(undefined)
  }
  function replace(next: Data = samples) {
    setData(next)
    select(latest(next))
  }
  return {
    data,
    monthKey,
    select,
    assumed,
    setAssumed,
    replace,
    average,
    setAverage,
    current,
    setCurrent,
  }
}
const monthTitle = (key: string) => key.slice(0, 4) + '년 ' + Number(key.slice(5)) + '월'

export default function Report({
  model,
  view,
}: {
  model: ReturnType<typeof useReport>
  view: 'home' | 'spending' | 'cards'
}) {
  const { data, monthKey, select, assumed, setAssumed, replace, average, current } = model
  const [show, setShow] = useState(false)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [notice] = useState(() => (location.state as { notice?: string } | null)?.notice)
  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice)
      void navigate(location.pathname, { replace: true, state: null })
  }, [location.state, navigate, location.pathname])
  const month = Number(monthKey.slice(5))
  const rows = data[monthKey]
  const manual = rows[0].id.startsWith('manual-')
  const days =
    data === samples && month === 12
      ? 27
      : manual
        ? monthLength(monthKey)
        : periodDays(monthKey, rows)
  const previous = data[shiftMonth(monthKey, -1)]
  const actual = previous?.reduce((total, r) => total + r.amount, 0)
  const summary = summarize(rows, days)
  const before = previous && summarize(previous, days)
  const prior = assumed ?? actual ?? 0
  const matches = rankCards(rows, prior)
  // 진행 중인 달은 지출이 덜 모였으므로 평균에서 뺀다.
  const finished = days === monthLength(monthKey) ? monthKey : shiftMonth(monthKey, -1)
  const averaged = averageCandidates(data, finished)
  const used = average ? averaged : undefined
  const items = used?.items ?? monthCandidates(rows, prior)
  const comparison = {
    months: used?.months ?? [],
    assumed: used?.assumed ?? [],
    items,
    matches,
    verdict: judge(items, current),
  }
  const filter = categories.find((c) => c === params.get('category'))
  const main = view === 'home'
  const leader = summary.breakdown[0]
  const { frequent, change, activeDays, dailyAverage } = habits(rows, previous, days)
  const months = Object.keys(data).sort().reverse()
  return (
    <div className="report">
      {notice && <div role="status">{notice}</div>}
      <div className="report-tools">
        <div>
          <h1>{main ? '소비 리포트' : view === 'cards' ? '카드 추천' : '소비 분석'}</h1>
          <span className="source-tag">
            {data === samples ? '샘플 데이터' : manual ? '직접 입력' : '로컬 CSV'}
          </span>
        </div>
        <div>
          <label className="month-select">
            <AppIcon name="calendar" size={17} />
            {monthTitle(monthKey)}
            <AppIcon name="down" size={16} />
            <select
              aria-label="조회 월"
              value={monthKey}
              onChange={(e) => {
                select(e.target.value)
                if (filter) setParams({})
              }}
            >
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthTitle(m)}
                </option>
              ))}
            </select>
          </label>
          <button className="mb-primary" onClick={() => setShow(true)}>
            <AppIcon name="upload" size={17} />
            {data === samples ? '내역 가져오기' : '데이터 변경'}
          </button>
        </div>
      </div>
      {show && (
        <DataSource
          custom={data !== samples}
          close={() => setShow(false)}
          monthKey={monthKey}
          replace={(next) => {
            replace(next)
            setShow(false)
            setParams({})
          }}
        />
      )}
      {view === 'cards' ? (
        <Cards
          key={monthKey}
          comparison={comparison}
          averages={averaged?.months}
          month={month}
          prior={prior}
          actual={actual}
          current={current}
          onBasis={model.setAverage}
          onPrior={setAssumed}
          onCurrent={model.setCurrent}
        />
      ) : (
        <div
          className={'report-grid ' + (main ? '' : 'analysis') + (manual ? ' totals-only' : '')}
          key={monthKey + view}
        >
          {main && !manual && (
            <Trend current={summary.cumulative} previous={before?.cumulative} month={month} />
          )}
          {(!main || manual) && (
            <section className="mb-panel insight">
              <h2>
                {month}월 총 지출 · {money(summary.total)}
              </h2>
              <p>
                <b>{leader.category}</b> 비중이 {Math.round((leader.amount / summary.total) * 100)}
                %로 가장 높아요.{' '}
              </p>
              {!manual && (
                <dl className="habits">
                  <div>
                    <dt>하루 평균</dt>
                    <dd>
                      {money(dailyAverage)} · {activeDays}일 지출
                    </dd>
                  </div>
                  {frequent && (
                    <div>
                      <dt>최다 결제</dt>
                      <dd>
                        {frequent.merchant} {frequent.count}회 · {money(frequent.total)}
                      </dd>
                    </div>
                  )}
                  {change && (
                    <div>
                      <dt>전월 대비 최대 변화</dt>
                      <dd>
                        {change.category} {money(Math.abs(change.delta))}{' '}
                        {change.delta > 0 ? '증가' : '감소'}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
              <Link className="mb-more" to="/cards">
                카드 혜택 비교 <AppIcon name="arrow" size={16} />
              </Link>
            </section>
          )}
          {main && <Pick comparison={comparison} month={month} />}
          <Breakdown
            summary={summary}
            home={main}
            filter={main ? undefined : filter}
            onFilter={(c) =>
              main
                ? navigate(
                    '/spending?category=' + encodeURIComponent(c) + (manual ? '' : '#ledger'),
                  )
                : setParams(c === filter ? {} : { category: c }, { state: { keepScroll: true } })
            }
          />
          {!manual && (
            <Ledger
              rows={rows}
              month={month}
              full={!main}
              filter={main ? undefined : filter}
              onFilter={(c) => setParams(c ? { category: c } : {}, { state: { keepScroll: true } })}
            />
          )}
        </div>
      )}
      <p className="report-foot">
        <AppIcon name="info" size={15} />
        {manual
          ? month + '월 합계 기준 · '
          : month +
            '월 1일~' +
            days +
            '일 ' +
            (data === samples ? '샘플' : '가져온 내역') +
            ' 기준 · '}
        {used
          ? '카드 추천은 ' + monthTitles(used.months) + ' 평균 · '
          : assumed !== undefined
            ? '가정한 전월 실적 ' + money(prior) + ' 적용 · '
            : ''}
        가상 카드 비교이며 실제 발급이나 계좌 연결은 제공하지 않아요.
      </p>
    </div>
  )
}
