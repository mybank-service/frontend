import { Link } from 'react-router-dom'
import { useState } from 'react'
import AppIcon from '../../components/AppIcon'
import { monthTitles, Modal, money, type Match } from './shared'
import type { Candidate, Current, Verdict } from '../../lib/recommend'
import { brand } from '../../lib/brand'
import { cards, type Card } from '../../lib/spending'

function Plastic({ id }: { id: string }) {
  return (
    <span className={'plastic ' + id} aria-hidden="true">
      <svg viewBox="0 0 120 74" fill="none">
        <circle cx="109" cy="75" r="62" fill="white" opacity=".17" />
        <circle cx="110" cy="77" r="47" fill="white" opacity=".17" />
        <circle cx="110" cy="77" r="32" fill="white" opacity=".17" />
        <text x="10" y="17" fontSize="9" fontWeight="750" fill="white">
          {brand.name}
        </text>
        <rect x="11" y="31" width="17" height="13" rx="3" fill="#f6d797" />
        <path d="M11 35h5v5h-5m17 0h-5v-5h5m-12 0v-4m7 9v4" stroke="#b7935b" strokeWidth=".7" />
        <circle cx="96" cy="59" r="6" fill="#fff" opacity=".73" />
        <circle cx="104" cy="59" r="6" fill="#fff" opacity=".65" />
      </svg>
    </span>
  )
}
function rates(card: Card) {
  return card.id === 'black'
    ? '모든 항목 1.5%'
    : Object.entries(card.rates)
        .map(([name, v]) => name + ' ' + v + '%')
        .join(' · ')
}
function Details({ item, match, close }: { item: Candidate; match?: Match; close: () => void }) {
  const { card, net, history } = item
  const fee = Math.ceil(card.annualFee / 12)
  return (
    <Modal title="예상 혜택 계산" close={close}>
      <div className="card-info">
        <Plastic id={card.id} />
        <div>
          <b>{card.name}</b>
          <p>
            가상 카드 · 연회비 {money(card.annualFee)} · {rates(card)} 할인
          </p>
        </div>
      </div>
      {history ? (
        <>
          <p className="mb-note">
            이 카드를 달마다 썼다고 보고, 할인액에서 연회비 월 환산액 {money(fee)}을 뺀 금액이에요.
          </p>
          <dl className="calculation">
            {history.map((row) => (
              <div key={row.month}>
                <dt>
                  {Number(row.month.slice(5))}월{' '}
                  {row.eligible ? '할인 ' + money(row.gross) : '전월 실적 미달'}
                </dt>
                <dd>{money(row.net)}</dd>
              </div>
            ))}
            <div>
              <dt>월평균 순혜택</dt>
              <dd>{money(net)}</dd>
            </div>
          </dl>
          <p className="mb-note">
            실적을 못 채운 달은 할인 없이 연회비만 나간 것으로 계산해요. 평균은 원 미만을 버려요.
          </p>
        </>
      ) : (
        match && <MonthDetail match={match} fee={fee} />
      )}
    </Modal>
  )
}
function MonthDetail({ match, fee }: { match: Match; fee: number }) {
  const { card, benefits, net, eligible, gross } = match
  return (
    <>
      <p className="mb-note">
        {eligible ? '전월 실적 충족' : '실적 미충족 · 아래 금액은 조건 충족 시 예시'} (기준{' '}
        {money(card.minimum)})
      </p>
      <dl className="calculation">
        {Object.entries(benefits).map(([cat, value]) => (
          <div key={cat}>
            <dt>
              {cat} {card.rates[cat as keyof typeof benefits]}% 할인
            </dt>
            <dd>{money(value!)}</dd>
          </div>
        ))}
        <div>
          <dt>월 한도 {money(card.cap)} 적용 후</dt>
          <dd>{money(gross)}</dd>
        </div>
        <div>
          <dt>연회비 월 환산</dt>
          <dd>-{money(fee)}</dd>
        </div>
        <div>
          <dt>{eligible ? '예상 순혜택' : '조건 충족 시 순혜택'}</dt>
          <dd>{money(net)}</dd>
        </div>
      </dl>
      <p className="mb-note">
        각 항목의 할인액은 원 미만을 버리고, 연회비를 12로 나눈 금액은 원 단위로 올려요. 입력한 지출
        전부를 한 카드로 결제했다고 가정해요.
      </p>
    </>
  )
}

export type Comparison = {
  /** 평균 비교에 쓴 달. 한 달 비교면 비어 있다. */
  months: string[]
  assumed: string[]
  items: Candidate[]
  matches: Match[]
  verdict: Verdict
  /** 계산에 쓴 카드 지출 중 분류하지 못해 기타로 둔 금액 */
  unsorted: number
  /** 카드 내역이 없어 계산하지 않은 이유 */
  blocked?: string
}
/** 헤드라인 두 줄과 설명. 홈과 카드 추천이 같은 결론을 말하게 한다. */
function pitch({ verdict, months, matches, unsorted, blocked }: Comparison, month: number) {
  if (blocked) return { line: '카드 내역이 없어', result: '추천하지 않았어요', note: blocked }
  const { kind, best } = verdict
  if (kind === 'keep') {
    return {
      line: '지금 쓰는 카드가',
      result: '가장 이득이에요',
      note: '바꾸지 않아도 월 ' + money(verdict.now) + ' 혜택이에요',
    }
  }
  if (kind === 'switch') {
    return verdict.now === undefined
      ? {
          line: months.length ? '최근 소비 패턴이면' : month + '월 소비 패턴이면',
          amount: verdict.gain,
          result: '절약 예상',
          note: '연회비를 뺀 한 달 금액이에요',
        }
      : {
          line: '지금 카드보다 매달',
          amount: verdict.gain,
          result: '더 이득',
          note: best.card.name + '로 바꿨을 때예요',
        }
  }
  const met = months.length || matches.some((m) => m.eligible)
  return {
    line: met ? '이 소비에는' : '전월 실적을 채운',
    result: met ? '추천 카드가 없어요' : '카드가 없어요',
    note: !met
      ? '카드 추천에서 실적을 입력해 보세요'
      : unsorted
        ? '분류하지 못한 지출이 있어 혜택이 적게 나왔을 수 있어요'
        : '연회비를 빼면 혜택이 없어요',
  }
}
export function Pick({ comparison, month }: { comparison: Comparison; month: number }) {
  const [open, setOpen] = useState(false)
  const { verdict, matches, months } = comparison
  const { line, amount, result, note } = pitch(comparison, month)
  const { card } = verdict.best
  return (
    <section className="mb-panel pick">
      <div className="pick-art" aria-hidden="true">
        <i />
        <i />
        <i />
        <img src="/brand/mascot-hero.png" alt="" />
      </div>
      <h2>
        <AppIcon name="sparkle" size={18} />
        해담의 카드 추천
      </h2>
      <div className="pitch">
        {line}
        <br />
        {amount !== undefined && <em>{money(amount)}</em>} {result}
      </div>
      <p>{note}</p>
      {verdict.kind === 'switch' ? (
        <button className="featured" onClick={() => setOpen(true)}>
          <Plastic id={card.id} />
          <span>
            <b>{card.name}</b>
            <small>{rates(card)} 할인</small>
          </span>
          <AppIcon name="chevron" size={17} />
        </button>
      ) : (
        <div className="featured no-pick">
          {verdict.kind === 'keep'
            ? '소비가 달라지면 다시 비교해 드려요.'
            : '카드별 할인 조건과 전월 실적 기준을 비교해 보세요.'}
        </div>
      )}
      <Link className="mb-primary" to="/cards">
        {months.length ? monthTitles(months) + ' 평균으로 비교하기' : '가상 카드 혜택 비교하기'}
        <AppIcon name="arrow" size={18} />
      </Link>
      {open && (
        <Details
          item={verdict.best}
          match={matches.find((m) => m.card === card)}
          close={() => setOpen(false)}
        />
      )}
    </section>
  )
}
/** 숫자만 받는 금액 입력 */
function Amount({
  label,
  value,
  digits,
  onChange,
}: {
  label: string
  value: number
  digits: number
  onChange: (amount: number) => void
}) {
  return (
    <label>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value.toLocaleString('ko-KR')}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const s = e.target.value.replaceAll(',', '')
          if (/^\d*$/.test(s) && s.length <= digits) onChange(Number(s))
        }}
      />
      원
    </label>
  )
}
function netRange(nets: number[]) {
  const [low, high] = [Math.min(...nets), Math.max(...nets)]
  return low === high ? money(low) : low.toLocaleString('ko-KR') + '~' + money(high)
}
export function Cards({
  comparison,
  averages,
  month,
  prior,
  actual,
  current,
  onBasis,
  onPrior,
  onCurrent,
  onSort,
  bank = false,
  used,
}: {
  comparison: Comparison
  /** 평균 비교를 고를 수 있으면 그 달 목록 */
  averages?: string[]
  month: number
  prior: number
  actual?: number
  current: Current
  onBasis: (average: boolean) => void
  onPrior: (amount?: number) => void
  onCurrent: (current: Current) => void
  /** 가게별 분류 화면을 연다. */
  onSort: () => void
  /** 은행 내역이면 카드로 쓴 돈만 계산한다. */
  bank?: boolean
  /** 소비 총액과 다를 때 계산에 쓴 금액 */
  used?: string
}) {
  const [selected, setSelected] = useState<Candidate>()
  const { items, matches, months, assumed, verdict, unsorted, blocked } = comparison
  const average = months.length > 0
  const monthBest = matches.find((m) => m.eligible && m.net > 0)
  const { line, amount, result, note } = pitch(comparison, month)
  return (
    <>
      {(!blocked || averages) && (
        <section className="mb-panel criteria">
          <div className="criterion">
            <h2>비교 기준</h2>
            {averages ? (
              <div className="segmented">
                {[monthTitles(averages) + ' 평균', month + '월만'].map((label, i) => (
                  <button key={label} aria-pressed={average === !i} onClick={() => onBasis(!i)}>
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="mb-note">
                {bank ? '카드 내역이 말일까지 있는 달이' : '끝난 달의 내역이'} 두 달 이상이면
                평균으로 비교할 수 있어요.
              </p>
            )}
            {average ? (
              <p className="mb-note">
                달마다 직전 달 {bank && '카드 '}지출로 실적을 따져요.
                {assumed.length > 0 &&
                  ' ' +
                    assumed.map((m) => Number(m.slice(5)) + '월').join(', ') +
                    '은 직전 달 내역이 없어 그 달 지출로 가정했어요.'}
              </p>
            ) : (
              <div className="criterion-input">
                <span>전월 실적</span>
                <Amount label="전월 실적" value={prior} digits={12} onChange={onPrior} />
                <button className="mb-soft" onClick={() => onPrior()}>
                  초기화
                </button>
                <p className="mb-note">
                  {actual === undefined
                    ? '지난달 내역이 없어 0원부터 시작해요.'
                    : '지난달 ' + (bank ? '카드' : '총') + ' 지출은 ' + money(actual) + '이에요.'}
                </p>
              </div>
            )}
          </div>
          <div className="criterion">
            <h2>지금 쓰는 카드</h2>
            <select
              aria-label="지금 쓰는 카드"
              value={typeof current === 'number' ? 'custom' : (current ?? '')}
              onChange={(e) => {
                const v = e.target.value
                onCurrent(v === 'custom' ? 0 : v || undefined)
              }}
            >
              <option value="">선택 안 함</option>
              <option value="custom">내 카드 혜택 직접 입력</option>
              {cards.map((card) => (
                <option key={card.id} value={card.id}>
                  {card.name} (가상)
                </option>
              ))}
            </select>
            {typeof current === 'number' ? (
              <div className="criterion-input">
                <span>월 혜택</span>
                <Amount label="월 혜택" value={current} digits={7} onChange={onCurrent} />
                <p className="mb-note">
                  한 달 평균 할인·적립액에서 연회비를 12로 나눈 금액을 빼세요.
                </p>
              </div>
            ) : (
              <p className="mb-note">고르면 바꿨을 때 매달 얼마나 달라지는지 알려드려요.</p>
            )}
          </div>
        </section>
      )}
      <section className="mb-panel compare-cards">
        <div className="verdict" aria-live="polite">
          <strong>
            {line} {amount !== undefined && <em>{money(amount)}</em>} {result}
          </strong>
          <span>
            {note}
            {average &&
              monthBest &&
              monthBest.card !== verdict.best.card &&
              ' · ' + month + '월만 보면 ' + monthBest.card.name + '가 1위예요'}
          </span>
        </div>
        {bank && (
          <p className="mb-note">
            {used && used + '으로 계산했어요. '}
            계좌에서 나간 돈은 넣지 않아요. 체크카드로 쓴 돈도 계좌 출금으로 들어와 구분할 수 없어
            빠져요.
          </p>
        )}
        {!blocked && unsorted > 0 && (
          <p className="mb-note">
            카드로 쓴 돈 중 {money(unsorted)}은 가게 이름만으로 분류하지 못해 기타로 계산했어요.{' '}
            <button onClick={onSort}>가게별로 분류하기</button>에서 고치면 추천이 달라질 수 있어요.
          </p>
        )}
        {!blocked && (
          <>
            <h2>가상 카드별 {average ? '월평균' : '예상'} 순혜택</h2>
            <p className="mb-note">
              모든 {bank && '카드 '}지출을 한 카드에 모았다고 가정하고, 월 할인액에서 연회비 월
              환산액을 뺀 금액이에요.
            </p>
          </>
        )}
        {!blocked &&
          items.map((item) => {
            const { card, net, history } = item
            const missed = history
              ? history.filter((row) => !row.eligible).length
              : Number(!matches.find((m) => m.card === card)?.eligible)
            const using = current === card.id
            const gap = net - (verdict.now ?? 0)
            return (
              <button className="match-row" key={card.id} onClick={() => setSelected(item)}>
                <Plastic id={card.id} />
                <span>
                  <b>{card.name}</b>
                  {using && <small className="using">사용 중</small>}
                  {verdict.kind === 'switch' && verdict.best === item && <small>추천</small>}
                  <span>{rates(card)} 할인</span>
                </span>
                <span>
                  {history
                    ? '달마다 ' + netRange(history.map((r) => r.net))
                    : '전월 ' + money(card.minimum) + ' 이상'}
                  <span>
                    {history && missed
                      ? missed + '개월 실적 미달'
                      : '월 최대 ' + money(card.cap) + ' 할인'}
                  </span>
                </span>
                <span className={'net' + (net > 0 ? '' : ' muted')}>
                  <strong>{!history && missed ? '실적 미달' : money(net)}</strong>
                  {verdict.now !== undefined && !using && (
                    <span>
                      지금보다 {gap > 0 ? '+' : gap < 0 ? '-' : ''}
                      {money(Math.abs(gap))}
                    </span>
                  )}
                </span>
                <AppIcon name="chevron" size={18} />
              </button>
            )
          })}
      </section>
      {selected && (
        <Details
          item={selected}
          match={matches.find((m) => m.card === selected.card)}
          close={() => setSelected(undefined)}
        />
      )}
    </>
  )
}
