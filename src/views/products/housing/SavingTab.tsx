import type { ReactNode } from 'react'
import { koreanWon, rate, wonText } from '../../../lib/format'
import {
  buildSaving,
  koreanDate,
  rateTerms,
  taxFreeText,
  type HousingPolicy,
  type SavingAccount,
  type SavingForm,
  type SavingInput,
  type SavingResult,
} from '../../../lib/housing'
import {
  CalculationError,
  CalculatorForm,
  ChoiceField,
  NumberField,
  ResultPanel,
} from '../../tools/parts'
import { AnswerStatus, ChangedNotice, Question, isChanged, yesNo, type Answer } from './parts'

const accounts: Record<SavingAccount, string> = {
  GENERAL: '일반 통장',
  YOUTH: '청년 주택드림 통장',
}
const choices: Record<SavingForm['account'], string> = { ...accounts, BOTH: '두 통장 비교' }

const deductionText = ({ deduction }: SavingResult) =>
  deduction.eligible === null || deduction.amount === null
    ? '모름'
    : deduction.eligible
      ? wonText(deduction.amount)
      : '대상 아님'

function RateTable({ policy }: { policy: HousingPolicy }) {
  const terms = rateTerms(policy.rates)
  return (
    <details className="housing-details">
      <summary>가입 기간별 금리</summary>
      <table className="tool-table housing-table">
        <caption>연 %, 세전 · 확인일 {policy.checkedOn}</caption>
        <thead>
          <tr>
            <th scope="col">가입 기간</th>
            <th scope="col">일반</th>
            <th scope="col">청년</th>
          </tr>
        </thead>
        <tbody>
          {policy.rates.map((row, index) => (
            <tr key={row.overMonths}>
              <th scope="row">{terms[index]}</th>
              <td>{rate(row.general)}%</td>
              <td>{rate(row.youth)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="housing-note">
        청년 통장도 2년을 채우지 않으면 일반 금리를 받아요. 당첨돼서 해지할 때만 표의 청년 금리를
        받아요.
      </p>
    </details>
  )
}

export function SavingAnswer({
  input,
  result,
  policy,
}: {
  input: SavingInput[]
  result: SavingResult[]
  policy: HousingPolicy | null
}) {
  const [{ monthly, months }] = input
  const [first] = result
  const youth = result.find((item) => item.account === 'YOUTH')
  const rows: [label: ReactNode, value: (item: SavingResult) => string, emphasis?: boolean][] = [
    ['넣은 돈', (item) => wonText(item.paid)],
    ['금리(연, 세전)', (item) => `${rate(item.rate)}%`],
    ['이자(세전)', (item) => wonText(item.interest)],
    ['세금', (item) => wonText(item.tax)],
    ['받는 돈(세후)', (item) => wonText(item.payout), true],
    ['국민주택에서 인정되는 금액', (item) => wonText(item.nationalRecognized)],
    ['소득공제 금액(1년 동안 낼 때)', deductionText],
  ]
  return (
    <>
      {result.map((item) => (
        <p className="tool-headline" key={item.account}>
          {result.length > 1 && accounts[item.account]} <strong>{wonText(item.payout)}</strong>
        </p>
      ))}
      <p>
        매달 {koreanWon(monthly)}씩 {months}개월을 넣고 세금을 뗀 뒤 받는 돈이에요.
      </p>
      {first.overCapMonthly > 0 && (
        <p className="housing-callout">
          국민주택에서는 월 {koreanWon(monthly - first.overCapMonthly)}까지만 인정돼요. 매달{' '}
          {koreanWon(first.overCapMonthly)}은 인정되지 않지만 이자와 민영주택 예치금에는 들어가요.
        </p>
      )}
      <table className="tool-table housing-table">
        <caption>
          {result.length > 1 ? '같은 조건으로 비교한 두 통장' : accounts[first.account]}
        </caption>
        {result.length > 1 && (
          <thead>
            <tr>
              <th scope="col">항목</th>
              {result.map((item) => (
                <th scope="col" key={item.account}>
                  {item.account === 'YOUTH' ? '청년' : '일반'}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map(([label, value, emphasis], index) => (
            <tr key={index} className={emphasis ? 'emphasis' : undefined}>
              <th scope="row">{label}</th>
              {result.map((item) => (
                <td key={item.account}>{value(item)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="tool-explain">
        <h3>알아 두세요</h3>
        <ul>
          <li>금리는 회차마다가 아니라 전체 가입 기간으로 하나가 정해져요.</li>
          <li>소득공제 금액은 돌려받는 세금이 아니라, 세금을 매기는 소득에서 빼는 금액이에요.</li>
          {first.deduction.eligible === null && (
            <li>총급여를 넣으면 소득공제 금액을 볼 수 있어요.</li>
          )}
          {youth && <li>청년 통장: {taxFreeText(youth, policy)}</li>}
          {youth && policy && (
            <li>
              청년 우대금리는 먼저 넣은 {koreanWon(policy.youth.preferentialPrincipalCap)}까지만
              받아요.
            </li>
          )}
          <li>이자는 달 단위로 계산했어요. 실제 은행은 날짜로 계산해 조금 달라요.</li>
        </ul>
      </div>
      {youth && policy && (
        <details className="housing-details">
          <summary>청년 통장은 누가 가입하나요?</summary>
          <ul>
            <li>
              만 {policy.youth.minAge}~{policy.youth.maxAge}세 (병역 기간은 최대{' '}
              {policy.youth.serviceYearsMax}년까지 빼요)
            </li>
            <li>연 소득 {koreanWon(policy.youth.incomeMax)} 이하</li>
            <li>본인이 무주택</li>
            <li>{koreanDate(policy.youth.joinUntil)}까지 가입</li>
          </ul>
        </details>
      )}
      {policy && <RateTable policy={policy} />}
    </>
  )
}

export default function SavingTab({
  form,
  onForm,
  answer,
  policy,
}: {
  form: SavingForm
  onForm: (change: Partial<SavingForm>) => void
  answer: Answer<SavingInput[], SavingResult[]>
  policy: HousingPolicy | null
}) {
  const built = buildSaving(form)
  const { errorOf } = answer
  const shown = answer.answer
  const limits = form.account === 'YOUTH' ? policy?.youth : policy?.deposit
  return (
    <div className="tool-layout">
      <CalculatorForm
        title="넣을 돈과 기간"
        pending={answer.pending}
        onSubmit={() => void answer.submit(built)}
      >
        <ChoiceField
          name="account"
          legend="어떤 통장인가요?"
          options={choices}
          value={form.account}
          onChange={(account) => onForm({ account })}
          error={errorOf('account')}
        />
        <NumberField
          path="monthly"
          label="매달 넣을 돈"
          unit="원"
          value={form.monthly}
          onChange={(monthly) => onForm({ monthly })}
          help={`${limits ? `${koreanWon(limits.minMonthly)} ~ ${koreanWon(limits.maxMonthly)}, ` : ''}10원 단위`}
          error={errorOf('monthly')}
          reading
        />
        <NumberField
          path="months"
          label="넣을 기간"
          unit="개월"
          value={form.months}
          onChange={(months) => onForm({ months })}
          help={form.account === 'GENERAL' ? '1 ~ 360개월' : '1 ~ 120개월'}
          error={errorOf('months')}
        />
        <Question
          name="homelessHeadOrSpouse"
          legend="무주택 세대의 세대주이거나 그 배우자인가요?"
          options={yesNo}
          value={form.homelessHeadOrSpouse}
          onChange={(homelessHeadOrSpouse) => onForm({ homelessHeadOrSpouse })}
          error={errorOf('homelessHeadOrSpouse')}
        >
          <p className="bank-application-help">소득공제와 비과세를 받을 수 있는지 봐요.</p>
        </Question>
        <NumberField
          path="salary"
          label="총급여(1년)"
          unit="원"
          value={form.salary}
          onChange={(salary) => onForm({ salary })}
          help="모르면 비워 두세요."
          error={errorOf('salary')}
          reading
          optional
        />
        <CalculationError
          error={answer.error}
          fields={['account', 'monthly', 'months', 'salary', 'homelessHeadOrSpouse']}
        />
      </CalculatorForm>
      <ResultPanel
        pending={answer.pending}
        failed={!!answer.error}
        hasResult={!!shown}
        ruleVersion={shown?.result[0].ruleVersion}
      >
        {isChanged(built, shown?.input) && <ChangedNotice />}
        {shown && <SavingAnswer {...shown} policy={policy} />}
      </ResultPanel>
      <AnswerStatus
        pending={answer.pending}
        text={
          shown
            ? shown.result
                .map(
                  (item) =>
                    `${accounts[item.account]}으로 받는 돈은 ${wonText(item.payout)}이에요.`,
                )
                .join(' ')
            : ''
        }
      />
    </div>
  )
}
