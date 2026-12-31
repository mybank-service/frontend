import { useState } from 'react'
import { Link } from 'react-router-dom'
import { koreanWon } from '../../lib/format'
import {
  checkEligibility,
  emptyEligibility,
  koreanDate,
  questions,
  readEligibility,
  reasonText,
  seoulToday,
  typeLabels,
  type EligibilityForm,
  type EligibilityResult,
  type YouthPolicy,
} from '../../lib/youth'
import {
  CalculationError,
  ChoiceField,
  NumberField,
  TableScroll,
  errorFor,
  formatErrors,
} from '../tools/parts'
import { AnswerPanel, Check, useAnswer } from './youthParts'

const number = new Intl.NumberFormat('ko-KR')

export default function YouthEligibility({
  policy,
  onPercent,
}: {
  policy: YouthPolicy
  /** 들 수 있을 때 받을 비율을 만기 계산으로 넘긴다. */
  onPercent: (percent: number) => void
}) {
  const [form, setForm] = useState<EligibilityForm>(emptyEligibility)
  const [local, setLocal] = useState<Record<string, string>>({})
  const { sent, error, answer, fieldErrors, run } = useAnswer<EligibilityForm, EligibilityResult>()
  const set = (change: Partial<EligibilityForm>) =>
    setForm((current) => ({ ...current, ...change }))
  const ask = questions(form)
  const rule = policy.future.eligibility
  const { year, rows } = policy.future.medianIncome
  const text = (path: string) => errorFor(path, local, fieldErrors)
  async function submit() {
    const { body, checks } = readEligibility(form)
    setLocal(formatErrors(checks))
    if (!body) return
    const result = await run(form, (signal) => checkEligibility(body, signal))
    if (result?.eligible && result.contributionPercent !== null)
      onPercent(result.contributionPercent)
  }
  const amounts = [
    ...(ask.annualSales ? ['annualSales'] : []),
    ...(ask.income ? ['salary', 'totalIncome'] : []),
  ]
  return (
    <div className="tool-layout">
      <form
        className="tool-form"
        noValidate
        autoComplete="off"
        aria-labelledby="youth-eligibility-title"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="bank-application-field">
          <label htmlFor="calc-birthDate">
            생년월일 <i aria-hidden="true">*</i>
          </label>
          <input
            id="calc-birthDate"
            type="date"
            autoComplete="off"
            required
            max={seoulToday()}
            value={form.birthDate}
            onChange={(event) => set({ birthDate: event.target.value })}
            aria-invalid={!!text('birthDate')}
            aria-describedby={text('birthDate') ? 'calc-birthDate-error' : undefined}
          />
          {text('birthDate') && (
            <p className="bank-application-error" id="calc-birthDate-error">
              {text('birthDate')}
            </p>
          )}
        </div>
        <NumberField
          path="serviceMonths"
          label="군 복무 기간"
          unit="개월"
          value={form.serviceMonths}
          onChange={(serviceMonths) => set({ serviceMonths })}
          help={`나이에서 최대 ${rule.serviceMonthsMax}개월까지 빼요. 산업기능요원과 전문연구요원은 빼지 않아요.`}
          error={text('serviceMonths')}
          optional
        />
        <ChoiceField
          name="applicant"
          legend="어떤 일을 하나요?"
          options={{ EMPLOYEE: '직장인', SMALL_BUSINESS: '소상공인', NO_INCOME: '소득 없음' }}
          value={form.applicant}
          onChange={(applicant) => set({ applicant })}
          error={text('applicant')}
        />
        {ask.annualSales && (
          <NumberField
            path="annualSales"
            label="연매출"
            unit="원"
            value={form.annualSales}
            onChange={(annualSales) => set({ annualSales })}
            help="사업장이 여러 곳이면 모두 더해요."
            error={text('annualSales')}
            reading
          />
        )}
        {ask.income && (
          <>
            <NumberField
              path="salary"
              label="총급여"
              unit="원"
              value={form.salary}
              onChange={(salary) => set({ salary })}
              help="작년에 받은 세전 급여예요. 급여가 없으면 비워 두세요."
              error={text('salary')}
              reading
              optional
            />
            <NumberField
              path="totalIncome"
              label="종합소득금액"
              unit="원"
              value={form.totalIncome}
              onChange={(totalIncome) => set({ totalIncome })}
              help="프리랜서나 사업 소득을 신고했다면 적어요. 총급여와 둘 중 하나는 필요해요."
              error={text('totalIncome')}
              reading
              optional
            />
          </>
        )}
        {ask.leaveOrMilitaryPay && (
          <Check
            checked={form.leaveOrMilitaryPay}
            onChange={(leaveOrMilitaryPay) => set({ leaveOrMilitaryPay })}
          >
            육아휴직급여나 군 장병 급여를 받았어요
          </Check>
        )}
        {ask.smallCompany && (
          <Check checked={form.smallCompany} onChange={(smallCompany) => set({ smallCompany })}>
            중소기업에 다녀요 (유흥주점 같은 일부 업종 제외)
          </Check>
        )}
        {ask.newHire && (
          <Check checked={form.newHire} onChange={(newHire) => set({ newHire })}>
            작년에 처음 취업했어요
          </Check>
        )}
        {ask.nonCapitalWorkplace && (
          <Check
            checked={form.nonCapitalWorkplace}
            onChange={(nonCapitalWorkplace) => set({ nonCapitalWorkplace })}
          >
            일하는 곳이 서울, 경기, 인천 밖이에요
          </Check>
        )}
        <div className="bank-application-field youth-household">
          <label htmlFor="calc-householdSize">나를 포함한 가구원 수</label>
          <select
            id="calc-householdSize"
            autoComplete="off"
            value={form.householdSize}
            onChange={(event) => set({ householdSize: event.target.value })}
            aria-describedby="calc-householdSize-help"
          >
            {rows.map(({ householdSize }) => (
              <option key={householdSize} value={householdSize}>
                {householdSize}명
              </option>
            ))}
          </select>
          <p className="bank-application-help" id="calc-householdSize-help">
            주민등록등본에 함께 있는 배우자, 부모, 자녀, 미성년 동생을 세요.
          </p>
        </div>
        {ask.dualIncomeCouple && (
          <Check
            checked={form.dualIncomeCouple}
            onChange={(dualIncomeCouple) => set({ dualIncomeCouple })}
          >
            맞벌이 부부예요
          </Check>
        )}
        <NumberField
          path="householdIncome"
          label="가구 소득"
          unit="원"
          value={form.householdIncome}
          onChange={(householdIncome) => set({ householdIncome })}
          help="나를 포함한 가구원의 세전 연 소득을 모두 더해요."
          error={text('householdIncome')}
          reading
        />
        <ChoiceField
          name="leapAccount"
          legend="청년도약계좌가 있나요?"
          options={{ NONE: '없음', HOLDING: '가지고 있음', MATURED: '만기까지 채움' }}
          value={form.leapAccount}
          onChange={(leapAccount) => set({ leapAccount })}
          error={text('leapAccount')}
        />
        <Check checked={form.hopeSavings} onChange={(hopeSavings) => set({ hopeSavings })}>
          청년희망적금을 가지고 있어요
        </Check>
        <Check
          checked={form.financialIncomeTaxed}
          onChange={(financialIncomeTaxed) => set({ financialIncomeTaxed })}
        >
          최근 3년 안에 금융소득종합과세 대상이었어요
        </Check>
        <CalculationError
          error={error}
          fields={[
            'birthDate',
            'serviceMonths',
            'applicant',
            'leapAccount',
            'householdIncome',
          ].concat(amounts)}
        />
        <button
          className="button button-primary full youth-submit"
          type="submit"
          disabled={sent === form}
        >
          {sent === form ? '확인 중…' : '들 수 있는지 확인'}
        </button>
        <p className="bank-application-help">적은 내용은 저장하지 않아요.</p>
      </form>
      <div className="youth-side">
        <AnswerPanel
          label="자격 확인 결과"
          pending={!!sent}
          failed={!!error}
          stale={!!answer && answer.form !== form}
          headline={answer && <EligibilityHeadline result={answer.result} />}
          empty="조건을 적고 확인을 누르면 들 수 있는지와 정부 기여금을 알려 드려요."
        >
          {answer && (
            <EligibilityDetail result={answer.result} form={answer.form} policy={policy} />
          )}
        </AnswerPanel>
        <details className="youth-details">
          <summary>{year}년 기준중위소득 표</summary>
          <TableScroll captionId="youth-median-caption">
            <table className="tool-table youth-median">
              <caption id="youth-median-caption">
                가구의 세전 연 소득 기준이에요. {rule.householdPercentMax}%(맞벌이 2인{' '}
                {rule.householdPercentMaxDualIncome}%)를 넘으면 들 수 없어요. 단위: 원
              </caption>
              <thead>
                <tr>
                  <th scope="col">가구원</th>
                  <th scope="col">150%</th>
                  <th scope="col">200%</th>
                  <th scope="col">250%</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.householdSize}>
                    <th scope="row">{row.householdSize}인</th>
                    <td>{number.format(row.percent150)}</td>
                    <td>{number.format(row.percent200)}</td>
                    <td>{number.format(row.percent250)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </details>
      </div>
    </div>
  )
}

export function EligibilityHeadline({ result }: { result: EligibilityResult }) {
  if (!result.eligible)
    return (
      <p className="tool-headline">
        <strong>지금 조건으로는 들 수 없어요</strong>
      </p>
    )
  return (
    <p className="tool-headline">
      <strong>들 수 있는 조건이에요</strong>
      {result.contributionPercent ? (
        <b>
          정부가 넣은 돈의 {result.contributionPercent}%, 월 최대{' '}
          {koreanWon(result.monthlyContributionMax ?? 0)}을 얹어 줘요.
        </b>
      ) : (
        <b>정부 기여금은 없지만 이자에 세금이 붙지 않아요.</b>
      )}
    </p>
  )
}

export function EligibilityDetail({
  result,
  form,
  policy,
}: {
  result: EligibilityResult
  form: EligibilityForm
  policy: YouthPolicy
}) {
  const ask = questions(form)
  const input = {
    householdSize: Number(form.householdSize),
    dualIncomeCouple: ask.dualIncomeCouple && form.dualIncomeCouple,
  }
  return (
    <>
      {result.reasons.length > 0 && (
        <ul className="youth-reasons" aria-label="들 수 없는 이유">
          {result.reasons.map((code) => (
            <li key={code}>{reasonText(code, policy, input, result.countedAge)}</li>
          ))}
        </ul>
      )}
      {result.eligible && result.recruitment === 'CLOSED' && (
        <p className="youth-note">다만 지금은 모집 기간이 아니라 신청할 수 없어요.</p>
      )}
      {result.eligible && result.type && (
        <p className="youth-note">
          {result.ruleYear}년 기준 {typeLabels[result.type]}이에요. 나이는 오늘 계좌를 연다고 보고
          셌고, 복무 기간을 뺀 나이는 만 {result.countedAge}세예요.
          {result.type === 'PREFERRED' &&
            ask.smallCompany &&
            ' 우대형은 가입한 뒤에도 중소기업에 계속 다녀야 하고, 채우지 못하면 전체 기간이 일반형 비율로 바뀌어요.'}
        </p>
      )}
      <Preview result={result} policy={policy} />
      {result.eligible && (
        <Link className="button button-outline youth-next" to="#youth-maturity">
          이 비율로 받을 돈 계산하기
        </Link>
      )}
      <p className="tool-chart-note">
        제도 확인일 {koreanDate(policy.checkedOn)}. 실제 심사 결과와 다를 수 있어요.
      </p>
    </>
  )
}

function Preview({ result, policy }: { result: EligibilityResult; policy: YouthPolicy }) {
  const preview = result.preview2027
  if (!preview) return null
  const planned =
    policy.future.contribution.find(({ year }) => year === 2027)?.requirementStatus === 'PLANNED'
  return (
    <div className="tool-explain youth-preview">
      <h3>2027년 모집에서는</h3>
      {preview.status === 'UNCONFIRMED' || preview.contributionPercent === null ? (
        <p>아직 정해지지 않았어요.</p>
      ) : (
        <>
          <p>
            <strong>기여금 {preview.contributionPercent}%</strong>
            {result.contributionPercent !== null &&
              (preview.contributionPercent === result.contributionPercent
                ? '로 지금과 같아요.'
                : `로 바뀔 예정이에요. 지금은 ${result.contributionPercent}%예요.`)}
            {!result.eligible && '로 들 수 있을 것으로 보여요.'}
          </p>
          <p>
            예산은 확정됐지만 모집 공고 전이에요.
            {planned && ' 가입 조건은 아직 계획이라 바뀔 수 있어요.'}
          </p>
        </>
      )}
    </div>
  )
}
