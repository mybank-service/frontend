import { useState } from 'react'
import { rate, wonText } from '../../lib/format'
import {
  calculateMaturity,
  contributionOptions,
  koreanDate,
  readMaturity,
  type MaturityForm,
  type MaturityResult,
  type YouthPolicy,
} from '../../lib/youth'
import { CalculationError, NumberField, ResultTable, errorFor, formatErrors } from '../tools/parts'
import { AnswerPanel, useAnswer } from './youthParts'

const number = new Intl.NumberFormat('ko-KR')
const preferentialNames: Record<string, string> = {
  LOW_INCOME: '소득이 낮은 사람',
  FINANCIAL_COUNSELING: '재무상담을 받은 사람',
}

export default function YouthMaturity({
  policy,
  percent,
}: {
  policy: YouthPolicy
  /** 자격 확인에서 이어받은 비율 */
  percent: number | null
}) {
  const { future } = policy
  const options = contributionOptions(future.contribution)
  const [form, setForm] = useState<MaturityForm>({
    monthly: number.format(future.monthlyMax),
    rate: rate(future.baseRate),
    contributionPercent: String(
      percent ?? options.find((option) => option.percent > 0)?.percent ?? 0,
    ),
  })
  const [inherited, setInherited] = useState(percent)
  if (percent !== inherited) {
    setInherited(percent)
    if (percent !== null) setForm({ ...form, contributionPercent: String(percent) })
  }
  const [local, setLocal] = useState<Record<string, string>>({})
  const { sent, error, answer, fieldErrors, run } = useAnswer<MaturityForm, MaturityResult>()
  const set = (change: Partial<MaturityForm>) => setForm((current) => ({ ...current, ...change }))
  const chosen = options.find((option) => String(option.percent) === form.contributionPercent)
  const maxRates = future.maxRates.map((value) => `${rate(value)}%`).join(' 또는 ')
  function submit() {
    const { body, checks } = readMaturity(form)
    setLocal(formatErrors(checks))
    if (body) void run(form, (signal) => calculateMaturity(body, signal))
  }
  return (
    <div className="tool-layout">
      <form
        className="tool-form"
        noValidate
        autoComplete="off"
        aria-labelledby="youth-maturity-title"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <NumberField
          path="monthly"
          label="매달 넣을 돈"
          unit="원"
          value={form.monthly}
          onChange={(monthly) => set({ monthly })}
          help={`${number.format(future.monthlyMin)}원~${number.format(future.monthlyMax)}원, ${number.format(future.monthlyUnit)}원 단위`}
          error={errorFor('monthly', local, fieldErrors)}
          reading
        />
        <NumberField
          path="rate"
          label="금리(연, 세전)"
          unit="%"
          value={form.rate}
          onChange={(value) => set({ rate: value })}
          help={`기본 ${rate(future.baseRate)}%, 은행에 따라 최고 ${maxRates}`}
          error={errorFor('rate', local, fieldErrors)}
        />
        <div className="bank-application-field">
          <label htmlFor="calc-contributionPercent">정부 기여금 비율</label>
          <select
            id="calc-contributionPercent"
            autoComplete="off"
            value={form.contributionPercent}
            onChange={(event) => set({ contributionPercent: event.target.value })}
            aria-describedby="calc-contributionPercent-help"
          >
            {options.map((option) => (
              <option key={option.percent} value={option.percent}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="bank-application-help" id="calc-contributionPercent-help">
            {chosen?.planned
              ? '예산은 확정됐지만 모집 공고 전인 비율이에요.'
              : percent !== null && String(percent) === form.contributionPercent
                ? '자격 확인 결과에서 가져왔어요. 직접 바꿀 수도 있어요.'
                : '위에서 자격을 확인하면 비율을 자동으로 넣어 드려요.'}
          </p>
        </div>
        <CalculationError error={error} fields={['monthly', 'rate']} />
        <button className="button button-primary full" type="submit" disabled={sent === form}>
          {sent === form ? '계산 중…' : '받을 돈 계산'}
        </button>
      </form>
      <div className="youth-side">
        <AnswerPanel
          label="만기 금액 결과"
          pending={!!sent}
          failed={!!error}
          stale={!!answer && answer.form !== form}
          headline={answer && <MaturityHeadline result={answer.result} />}
          empty="매달 넣을 돈과 금리를 적으면 만기에 받을 돈을 알려 드려요."
        >
          {answer && <MaturityDetail result={answer.result} form={answer.form} policy={policy} />}
        </AnswerPanel>
        <details className="youth-details">
          <summary>금리는 어떻게 정해지나요?</summary>
          <p>
            모든 은행의 기본금리는 연 {rate(future.baseRate)}%예요. 우대 조건을 채우면 은행에 따라
            최고 {maxRates}까지 올라가요.
          </p>
          <ul>
            {future.preferentials.map((item) => (
              <li key={item.code}>
                {preferentialNames[item.code] ?? item.code}: {rate(item.rate)}%p 더
                {item.salaryMax !== null && ` (총급여 ${wonText(item.salaryMax)} 이하)`}
              </li>
            ))}
            <li>나머지 우대 조건은 은행마다 달라요.</li>
          </ul>
        </details>
      </div>
    </div>
  )
}

/** 36개월이면 "3년", 나누어떨어지지 않으면 "30개월" */
const period = (months: number) => (months % 12 ? `${months}개월` : `${months / 12}년`)

export function MaturityHeadline({ result }: { result: MaturityResult }) {
  return (
    <p className="tool-headline">
      {period(result.months)} 뒤 <strong>{wonText(result.payout)}</strong>을 받아요.
    </p>
  )
}

export function MaturityDetail({
  result,
  form,
  policy,
}: {
  result: MaturityResult
  form: MaturityForm
  policy: YouthPolicy
}) {
  const { comparison } = result
  const base = rate(policy.future.baseRate)
  return (
    <>
      <p className="youth-note">
        일반 적금이라면 <b>연 {result.effectiveRate}%</b>와 같아요. {comparison.name}(가상 상품, 연{' '}
        {rate(comparison.rate)}%)에 같은 돈을 넣고 세금을 뗀 {wonText(comparison.payout)}보다{' '}
        <b>{wonText(comparison.difference)}</b> 많아요.
      </p>
      <ResultTable
        caption={`월 ${wonText(Number(form.monthly.replace(/\D/g, '')))} · ${result.months}개월 · 연 ${form.rate}% · 기여금 ${form.contributionPercent}%`}
        rows={[
          ['내가 넣은 돈', wonText(result.paid)],
          ['이자(세전)', wonText(result.interest)],
          ['정부 기여금', wonText(result.contribution)],
          ['기여금의 이자', wonText(result.contributionInterest)],
          ['세금', result.tax ? wonText(result.tax) : '0원(비과세)'],
          ['받는 돈(세후)', wonText(result.payout), true],
        ]}
      />
      <ul className="youth-points">
        <li>기여금의 이자는 우대금리가 아니라 기본금리 연 {base}%로 계산해요.</li>
        <li>중간에 해지하면 기여금이 없고 이자에 세금도 내요. 해지 이율은 은행마다 달라요.</li>
        <li>매달 같은 돈을 빠짐없이 넣는다고 보고 계산해서 실제 받는 돈과 조금 다를 수 있어요.</li>
      </ul>
      <p className="tool-chart-note">제도 확인일 {koreanDate(policy.checkedOn)}</p>
    </>
  )
}
