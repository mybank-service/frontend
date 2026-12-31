import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  bankReturn,
  excludedGroups,
  firstMonth,
  isCardComplete,
  lastCoveredMonth,
  mergeBank,
  returnMessage,
  shownMonths,
  type BankSpending,
} from '../../lib/bankLink'
import {
  categories,
  samples,
  summarize,
  rankCards,
  type Category,
  type Expense,
} from '../../lib/spending'
import { useAuth } from '../../stores/auth'
import AppIcon from '../../components/AppIcon'
import { brand } from '../../lib/brand'
import { Excluded } from './BankLink'
import { Breakdown, Ledger } from './Breakdown'
import { Cards, Pick } from './Recommendations'
import DataSource, { type Data } from './DataSource'
import MerchantSort from './MerchantSort'
import Trend from './Trend'
import { dateTitle, money, monthTitles } from './shared'
import Accounts, { MoneyFlow } from './Accounts'
import { monthIncome, sampleIncome, saveFlow, savePrompt } from '../../lib/accounts'
import { habits } from '../../lib/habits'
import { merchantGroups, verdictChange } from '../../lib/merchantSort'
import { monthLength, periodDays, shiftMonth } from '../../lib/period'
import {
  averageCandidates,
  judge,
  monthCandidates,
  type Current,
  type Verdict,
} from '../../lib/recommend'

const latest = (data: Data) => Object.keys(data).sort().at(-1)!
const total = (rows: Expense[]) => rows.reduce((sum, row) => sum + row.amount, 0)
/** `onBankChange`는 은행 내역을 새로 불러오거나 지울 때 부른다. */
export function useReport(onBankChange?: () => void) {
  const [local, setLocal] = useState(samples)
  const [bank, setBank] = useState<BankSpending>()
  const [added, setAdded] = useState<Data>()
  const [fixes, setFixes] = useState<ReadonlyMap<string, Category>>(new Map())
  const merged = useMemo(() => bank && mergeBank(bank, added, fixes), [bank, added, fixes])
  const data = useMemo(
    () => (bank && merged ? shownMonths(bank, merged) : local),
    [bank, merged, local],
  )
  const [chosen, setMonth] = useState(latest(samples))
  const [assumed, setAssumed] = useState<number>()
  const [average, setAverage] = useState(true)
  const [current, setCurrent] = useState<Current>()
  function select(key: string) {
    setMonth(key)
    setAssumed(undefined)
  }
  /** 은행 내역이 있으면 합치고, 없으면 교체한다. 더할 내역이 없으면 이유를 돌려준다. */
  function replace(next?: Data): string | undefined {
    if (bank && next) {
      const { addedMonth, dropped, covered } = mergeBank(bank, next)
      if (!addedMonth)
        return (
          dropped +
          '건 모두 은행 카드 내역과 겹쳐요. ' +
          dateTitle(covered!) +
          ' 뒤에 쓴 내역 중 은행에 없는 것만 더할 수 있어요.'
        )
      setAdded(next)
      select(addedMonth)
      return
    }
    forgetBank()
    setLocal(next ?? samples)
    select(latest(next ?? samples))
  }
  function loadBank(spending: BankSpending) {
    onBankChange?.()
    setBank(spending)
    setLocal(samples)
    const next = mergeBank(spending, added)
    select(firstMonth({ ...next, data: shownMonths(spending, next) }))
  }
  function forgetBank() {
    onBankChange?.()
    setBank(undefined)
    setAdded(undefined)
    setFixes(new Map())
    setAssumed(undefined)
  }
  return {
    data,
    bank,
    merged,
    loadBank,
    forgetBank,
    fixes,
    /** 분류가 없으면 고친 것을 지운다. */
    fix: (merchant: string, category?: Category) =>
      setFixes((before) => {
        const next = new Map(before)
        if (category) next.set(merchant, category)
        else next.delete(merchant)
        return next
      }),
    // 내역이 바뀌어 고른 달이 없어지면 가장 최근 달을 본다.
    monthKey: data[chosen] ? chosen : latest(data),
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
  const { bank, merged } = model
  const { user } = useAuth()
  const customer = user?.role === 'CUSTOMER'
  const [params, setParams] = useSearchParams()
  const [returned, setReturned] = useState(() => bankReturn(params.get('bankLink')))
  const [show, setShow] = useState(customer && !!returned)
  const navigate = useNavigate()
  const location = useLocation()
  const [notice] = useState(() => (location.state as { notice?: string } | null)?.notice)
  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice)
      void navigate(location.pathname, { replace: true, state: null })
  }, [location.state, navigate, location.pathname])
  useEffect(() => {
    if (!params.has('bankLink')) return
    const rest = new URLSearchParams(params)
    rest.delete('bankLink')
    setParams(rest, { replace: true })
  }, [params, setParams])
  function close() {
    setShow(false)
    setReturned(undefined)
  }
  const month = Number(monthKey.slice(5))
  const rows = data[monthKey]
  /** 은행을 불러왔는데 지출이 한 건도 없다. */
  const nothing = !rows.length
  const manual = !bank && rows[0].id.startsWith('manual-')
  const days =
    data === samples && month === 12
      ? 27
      : manual
        ? monthLength(monthKey)
        : periodDays(monthKey, rows)
  const previous = data[shiftMonth(monthKey, -1)]
  // 카드 혜택과 전월 실적은 카드로 쓴 돈만 센다. 은행 내역이 아니면 모두 카드로 본다.
  const cards = merged?.cards ?? data
  const cardRows = cards[monthKey] ?? []
  const covered = merged?.covered
  /** 보고 있는 달의 말일까지 카드 내역이 없으면 그 마지막 날짜 */
  const complete = !merged || isCardComplete(merged, monthKey)
  const uncovered = complete ? undefined : covered
  const cardPrevious = cards[shiftMonth(monthKey, -1)]
  const actual = cardPrevious && total(cardPrevious)
  const summary = summarize(rows, days)
  // 카드 내역이 덜 들어온 달을 지난달과 비교하면 덜 쓴 것처럼 보인다.
  const compared = complete ? previous : undefined
  const skipped =
    previous && !complete
      ? '카드 내역이 다 들어온 달이 아니라서 지난달과 비교하지 않았어요'
      : undefined
  const before = compared && summarize(compared, days)
  const prior = assumed ?? actual ?? 0
  const matches = rankCards(cardRows, prior)
  // 진행 중인 달은 지출이 덜 모였으므로 평균에서 뺀다.
  const finished = days === monthLength(monthKey) ? monthKey : shiftMonth(monthKey, -1)
  const last = covered && lastCoveredMonth(covered)
  const averaged = averageCandidates(cards, last && last < finished ? last : finished)
  const used = average ? averaged : undefined
  const items = used?.items ?? monthCandidates(cardRows, prior)
  const blocked =
    bank && !covered
      ? merged?.unbilled.length
        ? '연결된 카드에 아직 청구 내역이 없어요'
        : '연결된 카드가 없어요'
      : bank && !used && !cardRows.length
        ? month + '월에 카드로 쓴 내역이 없어요'
        : undefined
  const usedMonths = used?.months ?? [monthKey]
  const sumOf = (source: Data) => usedMonths.reduce((sum, key) => sum + total(source[key] ?? []), 0)
  const cardTotal = sumOf(cards)
  const unsorted = total(
    usedMonths.flatMap((key) => cards[key] ?? []).filter((row) => row.unsorted),
  )
  const comparison = {
    blocked,
    months: used?.months ?? [],
    assumed: used?.assumed ?? [],
    items,
    matches,
    unsorted,
    verdict: blocked ? { kind: 'none' as const, best: items[0] } : judge(items, current),
  }
  const pending = bank ? merchantGroups(data, model.fixes).filter((g) => !g.category) : []
  /** 분류 화면을 열 때의 상태. 열려 있는 동안만 있다. */
  const [sorting, setSorting] = useState<{ fixes: typeof model.fixes; verdict: Verdict }>()
  const [outcome, setOutcome] = useState<{ text: string; basis: unknown[] }>()
  // 달이나 비교 기준을 바꾸면 앞서 알린 변화는 더 맞지 않는다.
  const basis = [merged, monthKey, assumed, average, current]
  const changed = outcome?.basis.every((value, i) => value === basis[i]) ? outcome.text : ''
  const outcomeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])
  const sort = () => setSorting({ fixes: model.fixes, verdict: comparison.verdict })
  const filter = categories.find((c) => c === params.get('category'))
  const main = view === 'home'
  const leader = summary.breakdown[0]
  const { frequent, change, activeDays, dailyAverage } = habits(rows, compared, days)
  const months = Object.keys(data).sort().reverse()
  const income = bank ? monthIncome(bank, monthKey) : data === samples ? sampleIncome : null
  const flowNote = [
    !complete
      ? (covered
          ? '카드 내역이 ' + dateTitle(covered) + '까지라 '
          : '카드 청구 내역이 아직 없어 ') + '남은 돈이 실제보다 많아 보일 수 있어요.'
      : merged?.unbilled.length
        ? merged.unbilled.join(', ') + ' 내역이 없어 남은 돈이 실제보다 많아 보일 수 있어요.'
        : days < monthLength(monthKey) && month + '월 ' + days + '일까지의 금액이에요.',
    income === null &&
      (bank
        ? '연결된 계좌가 없어 들어온 돈은 알 수 없어요.'
        : '들어온 돈은 은행을 연결하면 볼 수 있어요.'),
  ]
    .filter(Boolean)
    .join(' ')
  const monthSelect = (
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
  )
  const coverage = merged && (uncovered || merged.unbilled.length > 0) && (
    <div className="mb-panel report-notice" role="status">
      <span>
        {merged.unbilled.length > 0 && merged.unbilled.join(', ') + '는 아직 청구 내역이 없어요. '}
        {uncovered && (
          <>
            카드 내역은 <b>{dateTitle(uncovered)}까지</b>예요.{' '}
            {merged.added
              ? '그 뒤는 직접 더한 ' +
                merged.added +
                '건이에요.' +
                (merged.dropped ? ' 은행 내역과 겹치는 ' + merged.dropped + '건은 뺐어요.' : '')
              : '그 뒤에 카드로 쓴 돈은 CSV나 직접 입력으로 더해 주세요.'}
          </>
        )}
      </span>
      <button className="mb-soft" onClick={() => setShow(true)}>
        카드 내역 더하기
      </button>
    </div>
  )
  return (
    <div className="report">
      {notice && <div role="status">{notice}</div>}
      {!user && returned && (
        <div className="mb-panel report-notice" role="status">
          <span>{returnMessage(returned) || returnMessage('login_required')}</span>
          <Link className="mb-soft" to="/login?redirect=%2Fspending">
            로그인
          </Link>
        </div>
      )}
      <div className="report-tools">
        <div>
          <h1>{main ? '내 금융 한눈에' : view === 'cards' ? '카드 추천' : '소비 분석'}</h1>
          <span className="source-tag">
            {merged
              ? '가짜 은행 내역' + (merged.added ? ' + 직접 더함' : '')
              : data === samples
                ? '샘플 데이터'
                : manual
                  ? '직접 입력'
                  : '로컬 CSV'}
          </span>
        </div>
        <div>
          {!main && monthSelect}
          <button className="mb-primary" onClick={() => setShow(true)}>
            <AppIcon name="upload" size={17} />
            {data === samples ? '내역 가져오기' : '데이터 변경'}
          </button>
        </div>
      </div>
      {main && (
        <p className="mb-note sim-note">
          {brand.name}은 은행이 아니에요. 여기 보이는 계좌와 거래, 상품은 모두 가상이고 실제 돈은
          움직이지 않아요. <Link to="/about">서비스 소개</Link>
        </p>
      )}
      {show && (
        <DataSource
          custom={data !== samples}
          close={close}
          monthKey={monthKey}
          customer={customer}
          returned={returned}
          bank={merged}
          onUnlink={model.forgetBank}
          onBank={(spending) => {
            model.loadBank(spending)
            close()
            setParams({}, { replace: true })
          }}
          replace={(next) => {
            const problem = replace(next)
            if (problem) return problem
            close()
            setParams({})
          }}
        />
      )}
      {main && (
        <>
          <Accounts model={model} home />
          <MoneyFlow
            month={month}
            income={income}
            spend={summary.total}
            note={flowNote}
            sample={data === samples}
          >
            {monthSelect}
          </MoneyFlow>
          <Link className="mb-panel save-line" to="/save">
            <span>{savePrompt(saveFlow(model))}</span>
            <AppIcon name="arrow" size={18} />
          </Link>
        </>
      )}
      {coverage}
      {sorting && bank && (
        <MerchantSort
          data={data}
          fixes={model.fixes}
          onFix={model.fix}
          outcome={verdictChange(sorting.verdict, comparison.verdict)}
          close={() => {
            setSorting(undefined)
            if (sorting.fixes !== model.fixes)
              setOutcome({ text: verdictChange(sorting.verdict, comparison.verdict), basis })
          }}
        />
      )}
      {changed && (
        <div className="mb-panel report-notice" role="status" tabIndex={-1} ref={outcomeRef}>
          {changed}
        </div>
      )}
      {view === 'spending' && pending.length > 0 && (
        <div className="mb-panel report-notice">
          <span>
            불러온 내역에 분류하지 못한 지출{' '}
            <b>{money(pending.reduce((sum, group) => sum + group.total, 0))}</b>, 가게{' '}
            <b>{pending.length}곳</b>이 있어요.
          </span>
          <button className="mb-soft" onClick={sort}>
            가게별로 분류하기
          </button>
        </div>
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
          bank={!!bank}
          used={
            !blocked && cardTotal !== sumOf(data)
              ? (used ? monthTitles(usedMonths) : month + '월') + ' 카드로 쓴 ' + money(cardTotal)
              : undefined
          }
          onBasis={model.setAverage}
          onPrior={setAssumed}
          onCurrent={model.setCurrent}
          onSort={sort}
        />
      ) : (
        <div
          className={'report-grid ' + (main ? '' : 'analysis') + (manual ? ' totals-only' : '')}
          key={monthKey + view}
        >
          {nothing && (
            <section className="mb-panel">
              <h2>{month}월 지출이 없어요</h2>
              <p className="mb-note">불러온 은행 내역에 지출이 한 건도 없어요.</p>
            </section>
          )}
          {main && !manual && !nothing && (
            <Trend
              current={summary.cumulative}
              previous={before?.cumulative}
              skipped={skipped}
              month={month}
            />
          )}
          {(!main || manual) && !nothing && (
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
              {skipped && <p className="mb-note">{skipped}</p>}
              <Link className="mb-more" to="/cards">
                카드 혜택 비교 <AppIcon name="arrow" size={16} />
              </Link>
            </section>
          )}
          {main && <Pick comparison={comparison} month={month} />}
          {!nothing && (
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
          )}
          {!manual && !nothing && (
            <Ledger
              rows={rows}
              month={month}
              full={!main}
              filter={main ? undefined : filter}
              onFix={bank && model.fix}
              onFilter={(c) => setParams(c ? { category: c } : {}, { state: { keepScroll: true } })}
            />
          )}
        </div>
      )}
      {view === 'spending' && bank && <Excluded groups={excludedGroups(bank, monthKey)} />}
      <p className="report-foot">
        <AppIcon name="info" size={15} />
        {manual
          ? month + '월 합계 기준 · '
          : month +
            '월 1일~' +
            days +
            '일 ' +
            (bank ? '가짜 은행 내역' : data === samples ? '샘플' : '가져온 내역') +
            ' 기준 · '}
        {used && !blocked
          ? '카드 추천은 ' + monthTitles(used.months) + ' 평균 · '
          : assumed !== undefined
            ? '가정한 전월 실적 ' + money(prior) + ' 적용 · '
            : ''}
        가상 카드 비교이며 실제 {bank && '은행 연결이나 카드 '}발급
        {!bank && '이나 계좌 연결'}은 제공하지 않아요.
      </p>
    </div>
  )
}
