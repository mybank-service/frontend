import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import { ApiError } from '../../lib/api'
import { koreanWon, rate, wonText } from '../../lib/format'
import type { MonthFlow } from '../../lib/monthFlow'
import {
  conditionIf,
  createMatcher,
  excludedText,
  periodLabels,
  periodText,
  readForm,
  startForm,
  type MatchCondition,
  type MatchForm,
  type MatchMemory,
  type MatchResult,
  type MatchState,
} from '../../lib/savingsMatch'
import {
  fetchSavingsProducts,
  preferentialInfo,
  simulatedProductNotice,
  type SavingsProductList,
} from '../../lib/savingsProducts'
import { CalculationError, ChoiceField, NumberField, fieldId } from '../tools/parts'
import '../../styles/banking-products.css'
import '../../styles/tools.css'
import '../../styles/bank-lab.css'
import './save.css'

const conditions = (Object.keys(preferentialInfo) as (keyof typeof preferentialInfo)[]).filter(
  (code): code is MatchCondition => code !== 'YOUTH',
)
const fields = [
  'monthlyIncome',
  'monthlySpend',
  'cash',
  'monthly',
  'months',
  'birthDate',
  'conditions',
]
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

/** A different month starts the screen over with that month's numbers. */
export default function SavePage({ flow, memory }: { flow?: MonthFlow; memory: MatchMemory }) {
  const key = flow
    ? [flow.month, flow.income, flow.spend, flow.cash, flow.sample].join('|')
    : 'empty'
  return <Save key={key} flowKey={key} flow={flow} memory={memory} />
}

function Save({
  flow,
  flowKey,
  memory,
}: {
  flow?: MonthFlow
  flowKey: string
  memory: MatchMemory
}) {
  const [saved] = useState(() =>
    memory.current?.flow === flowKey ? memory.current : { form: startForm(flow), result: null },
  )
  const [form, setForm] = useState(saved.form)
  const [state, setState] = useState<MatchState>({ status: 'idle', result: saved.result })
  const [catalog, setCatalog] = useState<SavingsProductList | null>(null)
  const [catalogError, setCatalogError] = useState(false)
  const [catalogTry, setCatalogTry] = useState(0)
  const [matcher] = useState(() => createMatcher(setState, undefined, undefined, saved.result))
  const first = useRef(true)
  const { body, errors } = useMemo(() => readForm(form, today()), [form])
  useEffect(() => {
    matcher.update(body, first.current)
    first.current = false
    return matcher.stop
  }, [matcher, body])
  useEffect(() => {
    memory.current = {
      flow: flowKey,
      form,
      result: state.status === 'failed' ? null : state.result,
    }
  }, [memory, flowKey, form, state])
  useEffect(() => {
    const controller = new AbortController()
    setCatalogError(false)
    fetchSavingsProducts(undefined, controller.signal).then(setCatalog, () => {
      if (!controller.signal.aborted) setCatalogError(true)
    })
    return () => controller.abort()
  }, [catalogTry])

  const change = (fields: Partial<MatchForm>) => setForm((value) => ({ ...value, ...fields }))
  const input = (
    <MatchInputs
      key="input"
      form={form}
      errors={{ ...serverErrors(state), ...errors }}
      suggested={
        state.status === 'done' && state.result.suggestedMonthly > 0
          ? state.result.suggestedMonthly
          : null
      }
      onChange={change}
    />
  )
  const answer = (
    <section
      key="answer"
      className="save-answer"
      aria-label="저축 추천 결과"
      aria-busy={state.status === 'pending'}
    >
      <p className="bank-product-sr-only" role="status">
        {state.status === 'done' ? answerText(state.result) : ''}
      </p>
      {state.status === 'idle' && (
        <p className={state.result ? 'save-note' : 'empty-state'}>
          {Object.keys(errors).length > 0
            ? '표시된 입력란을 고치면 다시 계산해요.'
            : '월 수입과 월 지출을 넣으면 얼마를 모을 수 있는지 바로 보여 드려요.'}
        </p>
      )}
      {state.status === 'pending' && !state.result && (
        <div className="empty-state">계산하고 있어요.</div>
      )}
      {state.status === 'failed' && (
        <>
          <CalculationError error={state.error} fields={fields} />
          <button className="button button-outline" onClick={() => matcher.update(body, true)}>
            다시 계산하기
          </button>
        </>
      )}
      {state.status !== 'failed' && state.result && (
        <div className={state.status === 'done' ? undefined : 'tool-result-stale'}>
          <MatchAnswer
            result={state.result}
            catalog={catalog}
            onRetryNames={catalogError ? () => setCatalogTry((count) => count + 1) : undefined}
          />
        </div>
      )}
    </section>
  )
  return (
    <>
      <header className="page-title">
        <div>
          <h1>저축 추천</h1>
          <p>남는 돈으로 얼마를 모을 수 있는지 알아봅니다.</p>
        </div>
      </header>
      {flow && <FlowSource flow={flow} form={form} onChange={change} />}
      {/* With numbers already filled in, the answer comes first in reading and focus order. */}
      <div className={'save-layout' + (flow ? ' answer-first' : '')}>
        {flow ? [answer, input] : [input, answer]}
      </div>
      <aside className="save-aside" aria-labelledby="save-aside-title">
        <h2 id="save-aside-title">따로 볼 것</h2>
        <p>가입 조건과 목적이 달라 추천 순위에 넣지 않았어요.</p>
        <Link to="/products/youth" className="bank-lab-callout">
          <AppIcon name="sparkle" size={24} />
          <span>
            <strong>청년미래적금</strong>
            <span>나이와 소득 조건이 맞으면 정부 기여금을 받는 적금이에요.</span>
          </span>
          <AppIcon name="chevron" size={18} />
        </Link>
        <Link to="/products/housing" className="bank-lab-callout">
          <AppIcon name="home" size={24} />
          <span>
            <strong>주택청약</strong>
            <span>이자보다 집을 청약할 자격을 만드는 통장이에요.</span>
          </span>
          <AppIcon name="chevron" size={18} />
        </Link>
      </aside>
    </>
  )
}

const serverErrors = (state: MatchState): Record<string, string> =>
  state.status === 'failed' && state.error instanceof ApiError ? state.error.fieldErrors : {}

/** Says where the filled-in numbers came from, next to the answer they lead to. */
function FlowSource({
  flow,
  form,
  onChange,
}: {
  flow: MonthFlow
  form: MatchForm
  onChange: (change: Partial<MatchForm>) => void
}) {
  const { monthlyIncome, monthlySpend, cash } = startForm(flow)
  const edited =
    form.monthlyIncome !== monthlyIncome || form.monthlySpend !== monthlySpend || form.cash !== cash
  return (
    <p className="save-source">
      {flow.sample && !edited && <span className="tool-assumption">샘플</span>}
      {edited
        ? '직접 고친 값으로 계산했어요.'
        : `${Number(flow.month.slice(5))}월 ${flow.sample ? '가상' : '은행'} 내역 기준`}
      {edited && (
        <button
          type="button"
          className="text-button"
          onClick={() => onChange({ monthlyIncome, monthlySpend, cash })}
        >
          처음 값으로
        </button>
      )}
    </p>
  )
}

function MatchInputs({
  form,
  errors,
  suggested,
  onChange,
}: {
  form: MatchForm
  errors: Record<string, string>
  suggested: number | null
  onChange: (change: Partial<MatchForm>) => void
}) {
  const [open, setOpen] = useState(false)
  const birthError = errors.birthDate ?? ''
  const birthId = fieldId('birthDate')
  const picked = form.conditions.length + (form.birthDate ? 1 : 0)
  return (
    <form
      className="tool-form"
      noValidate
      autoComplete="off"
      aria-labelledby="save-form-title"
      onSubmit={(event) => event.preventDefault()}
    >
      <h2 id="save-form-title">한 달 돈 흐름</h2>
      <NumberField
        path="monthlyIncome"
        label="월 수입"
        unit="원"
        value={form.monthlyIncome}
        onChange={(monthlyIncome) => onChange({ monthlyIncome })}
        help="세금을 떼고 실제로 들어오는 돈"
        error={errors.monthlyIncome ?? ''}
        reading
      />
      <NumberField
        path="monthlySpend"
        label="월 지출"
        unit="원"
        value={form.monthlySpend}
        onChange={(monthlySpend) => onChange({ monthlySpend })}
        help="한 달 동안 쓰는 돈"
        error={errors.monthlySpend ?? ''}
        reading
      />
      <NumberField
        path="cash"
        label="지금 쓸 수 있는 돈"
        unit="원"
        value={form.cash}
        onChange={(cash) => onChange({ cash })}
        help="비상금이 충분한지 볼 때만 써요."
        error={errors.cash ?? ''}
        reading
        optional
      />
      <ChoiceField
        name="months"
        legend="모을 기간"
        options={periodLabels}
        value={form.months}
        onChange={(months) => onChange({ months })}
        error={errors.months}
      />
      <NumberField
        path="monthly"
        label="매달 저축할 돈"
        unit="원"
        value={form.monthly}
        onChange={(monthly) => onChange({ monthly })}
        help={
          form.monthly.trim()
            ? '1만원 단위'
            : `비워 두면 권장액${suggested === null ? '' : ` ${koreanWon(suggested)}`}으로 계산해요.`
        }
        error={errors.monthly ?? ''}
        reading
        optional
      />
      {form.monthly.trim() && (
        <button
          type="button"
          className="text-button save-suggested"
          onClick={() => onChange({ monthly: '' })}
        >
          권장액으로 계산하기
        </button>
      )}
      <details
        className="save-conditions"
        open={open || !!birthError || !!errors.conditions}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>
          우대 조건과 나이 <span>{picked ? `${picked}개 입력` : '(선택)'}</span>
        </summary>
        <fieldset>
          <legend>내가 채울 수 있는 조건</legend>
          {conditions.map((code) => (
            <label className="checkbox-label" key={code}>
              <input
                type="checkbox"
                autoComplete="off"
                checked={form.conditions.includes(code)}
                onChange={(event) =>
                  onChange({
                    conditions: event.target.checked
                      ? [...form.conditions, code]
                      : form.conditions.filter((item) => item !== code),
                  })
                }
              />
              <span>
                <strong>{preferentialInfo[code].name}</strong> {preferentialInfo[code].description}
              </span>
            </label>
          ))}
          {errors.conditions && <p className="bank-application-error">{errors.conditions}</p>}
        </fieldset>
        <div className="bank-application-field tool-field">
          <label htmlFor={birthId}>
            생년월일 <span className="tool-optional">(선택)</span>
          </label>
          <input
            id={birthId}
            type="date"
            autoComplete="off"
            value={form.birthDate}
            onChange={(event) => onChange({ birthDate: event.target.value })}
            aria-invalid={!!birthError}
            aria-describedby={`${birthId}-help${birthError ? ` ${birthId}-error` : ''}`}
          />
          <p className="bank-application-help" id={`${birthId}-help`}>
            나이 제한이 있는 상품을 볼 때만 쓰고 저장하지 않아요.
          </p>
          {birthError && (
            <p className="bank-application-error" id={`${birthId}-error`}>
              {birthError}
            </p>
          )}
        </div>
      </details>
    </form>
  )
}

/** The first line of the answer as one sentence; screen readers hear exactly this. */
export function answerText(result: MatchResult): string {
  if (!result.products.length) {
    if (result.notice === 'NO_SURPLUS') return '남는 돈이 없어 적금을 권하지 않아요.'
    if (result.notice === 'TOO_SMALL') return '남는 돈이 적어 적금을 권하지 않아요.'
    return '이 조건에 맞는 적금이 없어요.'
  }
  return `매달 ${koreanWon(result.monthly)}씩 모으면 ${periodText(result.months)} 뒤 이자로 ${wonText(result.combination.totalNetInterest)}(세후)을 받아요.`
}

export function MatchAnswer({
  result,
  catalog,
  onRetryNames,
}: {
  result: MatchResult
  catalog: SavingsProductList | null
  /** Set when the product names could not be loaded. */
  onRetryNames?: () => void
}) {
  const { combination, baseline, emergency, products, excluded, months } = result
  const product = (code: string): ReactNode => {
    const item = catalog?.items.find((entry) => entry.code === code)
    if (!item) return catalog || onRetryNames ? code : '상품 이름 확인 중'
    // The parking account is listed with the deposits.
    const kind = item.category === 'SAVINGS' ? 'savings' : 'deposits'
    return <Link to={`/products/${kind}/${encodeURIComponent(code)}`}>{item.name}</Link>
  }
  return (
    <>
      {!!emergency.shortBy && (
        <div className="save-notice">
          <strong>비상금을 먼저 채우세요</strong>
          <p>
            석 달 지출 {koreanWon(emergency.target)}(가정값)보다 {koreanWon(emergency.shortBy)}{' '}
            모자라요. 갑자기 돈이 필요해 적금을 깨면 이자가 크게 줄어요.
          </p>
        </div>
      )}
      {products.length > 0 ? (
        <>
          <p className="save-headline">
            매달 <strong>{koreanWon(result.monthly)}</strong>씩 모으면 {periodText(months)} 뒤
            이자로 <strong>{wonText(combination.totalNetInterest)}</strong>(세후)을 받아요
          </p>
          {result.notice === 'OVER_SURPLUS' && (
            <div className="save-notice">
              <strong>남는 돈보다 많이 넣어요</strong>
              <p>
                {result.surplus > 0
                  ? `한 달에 남는 돈은 ${koreanWon(result.surplus)}이에요. 끝까지 넣기 어려울 수 있어요.`
                  : '한 달에 남는 돈이 없어요. 끝까지 넣기 어려울 수 있어요.'}
              </p>
            </div>
          )}
          {result.surplus > 0 && (
            <p className="save-note">
              남는 돈 {koreanWon(result.surplus)} · 권장액 {koreanWon(result.suggestedMonthly)}.
              권장액은 남는 돈의 70%이고, 30%는 여유로 남긴 <b>가정값</b>이에요.
            </p>
          )}
          <h2>어떻게 나눠 넣을까</h2>
          <ul className="save-lines">
            {combination.lines.map((line) => (
              <li key={line.code}>
                <div>
                  <b>{product(line.code)}</b>
                  <span>
                    매달 {koreanWon(line.monthly)} · 연 {rate(line.rate)}%
                  </span>
                </div>
                <strong>{wonText(line.netInterest)}</strong>
              </li>
            ))}
            <li className="save-total">
              <b>이자 합계(세후)</b>
              <strong>{wonText(combination.totalNetInterest)}</strong>
            </li>
          </ul>
          <p className="save-note">
            파킹통장(연 {rate(baseline.rate)}%)에 모두 넣으면 {wonText(baseline.netInterest)}
            이에요.{' '}
            {baseline.difference > 0 && (
              <b>나눠 넣으면 {wonText(baseline.difference)} 더 받아요.</b>
            )}
          </p>
          <h2>상품 하나만 고른다면</h2>
          <p className="save-note">세후 이자가 큰 순서예요.</p>
          <ol className="save-lines save-ranking">
            {products.map((item, index) => (
              <li key={item.code}>
                <span className="save-rank">{index + 1}</span>
                <div>
                  <b>{product(item.code)}</b>
                  <span>
                    매달 {koreanWon(item.monthly)} · 연 {rate(item.rate)}%
                    {item.metConditions.length > 0 &&
                      ` (우대 ${item.metConditions.map((code) => preferentialInfo[code].name).join(', ')})`}
                  </span>
                  {item.restMonthly > 0 && (
                    <span>
                      한도를 넘는 {koreanWon(item.restMonthly)}은 파킹통장에 넣어{' '}
                      {wonText(item.restNetInterest)}
                    </span>
                  )}
                  {item.missedConditions
                    .filter((missed) => missed.extraNetInterest > 0)
                    .map((missed) => (
                      <span className="save-extra" key={missed.code}>
                        {conditionIf[missed.code]} 이자가 {wonText(missed.extraNetInterest)} 늘어요
                      </span>
                    ))}
                </div>
                <strong>{wonText(item.totalNetInterest)}</strong>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <p className="save-headline">{answerText(result)}</p>
          <p className="save-note">
            {result.notice
              ? '쓰는 돈을 먼저 살펴보고, 줄일 곳을 찾은 뒤 다시 계산해 보세요.'
              : '기간이나 생년월일을 바꿔 보세요.'}
          </p>
          {result.notice && (
            <Link to="/spending" className="button button-primary">
              소비 분석 보기
            </Link>
          )}
        </>
      )}
      {products.length > 0 && excluded.length > 0 && (
        <details className="save-details">
          <summary>빠진 상품 {excluded.length}개</summary>
          <ul>
            {excluded.map((item) => (
              <li key={item.code}>
                <b>{product(item.code)}</b> {excludedText(item.reason, months)}
              </li>
            ))}
          </ul>
        </details>
      )}
      {products.length > 0 && (
        <details className="save-details">
          <summary>계산 방법</summary>
          <ul>
            <li>금리는 세금을 떼기 전 연 금리이고, 이자는 모두 세금을 뗀 금액이에요.</li>
            <li>나눠 넣기는 금리가 높은 상품부터 한도까지 채운 결과예요.</li>
            <li>원 미만을 계좌마다 버려서, 다르게 나누면 조금 더 받을 수도 있어요.</li>
            <li>상품 하나만 고를 때 한도를 넘는 돈은 파킹통장에 넣는다고 계산했어요.</li>
            <li>매달 같은 돈을 만기까지 넣는다고 봤어요. 중간에 해지하면 이자가 줄어요.</li>
          </ul>
        </details>
      )}
      {onRetryNames && !catalog && (
        <p className="save-note" role="alert">
          상품 이름을 불러오지 못해 코드로 표시했어요.{' '}
          <button type="button" className="text-button" onClick={onRetryNames}>
            다시 불러오기
          </button>
        </p>
      )}
      {products.length > 0 && (
        <p className="save-note">
          {simulatedProductNotice} 금리(세전)와 우대 조건은 가정값이에요.
          {catalog && ` ${catalog.checkedOn} 기준.`}
        </p>
      )}
    </>
  )
}
