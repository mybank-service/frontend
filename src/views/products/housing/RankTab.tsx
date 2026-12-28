import { koreanWon } from '../../../lib/format'
import {
  buildRank,
  koreanDate,
  rankAnswer,
  type HousingArea,
  type HousingPolicy,
  type HousingRegion,
  type RankCheck,
  type RankForm,
  type RankInput,
  type RankResult,
  type RankSide,
  type Residence,
  type SharedForm,
} from '../../../lib/housing'
import {
  CalculationError,
  CalculatorForm,
  NumberField,
  ResultPanel,
  ResultTable,
} from '../../tools/parts'
import {
  AnswerStatus,
  ChangedNotice,
  DateField,
  Question,
  isChanged,
  yesNo,
  type Answer,
} from './parts'

const residences: Record<Residence, string> = {
  SEOUL_BUSAN: '서울·부산',
  METRO: '그 밖의 광역시',
  OTHER: '그 밖의 지역',
}
const regions: Record<HousingRegion, string> = {
  REGULATED: '규제지역',
  CAPITAL: '수도권(규제지역 제외)',
  NON_CAPITAL: '수도권 밖(규제지역 제외)',
}
const homes = { '0': '없어요', '1': '1채', '2': '2채 이상' }
const areas: Record<HousingArea, string> = {
  UP_TO_85: '85㎡ 이하',
  UP_TO_102: '102㎡ 이하',
  UP_TO_135: '135㎡ 이하',
  ALL: '모든 면적',
}

/** Name, what is needed and what the reader has, for one condition. */
function describe(check: RankCheck, input: RankInput): [name: string, need: string, mine: string] {
  const amount = (value: number | null | undefined, unit: string) =>
    value === null || value === undefined ? '-' : `${value}${unit}`
  const won = (value: number | null | undefined) =>
    value === null || value === undefined ? '-' : koreanWon(value)
  const owned = input.householdHomes > 1 ? '2채 이상' : `${input.householdHomes}채`
  switch (check.code) {
    case 'ADULT':
      return ['성년', '성년', `${koreanDate(input.birthDate)} 출생`]
    case 'NO_HOME':
      return ['세대의 집', '0채', owned]
    case 'MAX_ONE_HOME':
      return ['세대의 집', '1채 이하', owned]
    case 'JOIN_PERIOD':
      return ['가입 기간', amount(check.required, '개월'), amount(check.actual, '개월')]
    case 'PAY_COUNT':
      return ['납입 횟수', amount(check.required, '회'), amount(check.actual, '회')]
    case 'DEPOSIT':
      return ['예치금(가장 작은 면적)', won(check.required), won(check.actual ?? input.balance)]
    case 'HOUSEHOLD_HEAD':
      return ['세대주', '세대주', input.householdHead ? '세대주' : '세대주 아님']
    case 'NO_WIN_5_YEARS':
      return ['최근 5년 당첨', '없음', input.wonWithin5Years ? '있음' : '없음']
  }
}

function Conditions({ side, input, name }: { side: RankSide; input: RankInput; name: string }) {
  return (
    <details className="housing-details" open={!side.firstRank}>
      <summary>{name} 조건별로 보기</summary>
      <ResultTable
        caption="필요한 값과 내 값"
        rows={side.checks.map((check) => {
          const [label, need, mine] = describe(check, input)
          return [
            <>
              {label}
              <small>
                필요 {need} · 내 값 {mine}
                {!check.met && check.metOn && ` · ${koreanDate(check.metOn)}에 채워져요`}
              </small>
            </>,
            <span className={check.met ? undefined : 'housing-unmet'}>
              {check.met ? '충족' : '미충족'}
            </span>,
          ]
        })}
      />
    </details>
  )
}

export function RankAnswer({ input, result }: { input: RankInput; result: RankResult }) {
  const [national, ...nationalMore] = rankAnswer(result.national)
  const [privately, ...privateMore] = rankAnswer(result.private)
  // The deposit check is about the smallest area, whose amount the area list always carries.
  const smallest = result.private.areas.find(({ area }) => area === 'UP_TO_85')
  const privateSide = {
    ...result.private,
    checks: result.private.checks.map((check) =>
      check.code === 'DEPOSIT'
        ? { ...check, required: check.required ?? smallest?.required }
        : check,
    ),
  }
  return (
    <>
      <section className="housing-answer">
        <h3>국민주택</h3>
        <p className="tool-headline">
          <strong>{national}</strong>
        </p>
        {nationalMore.length > 0 && <p>{nationalMore.join('. ')}.</p>}
        <p className="housing-note">나라나 공공기관이 짓거나 지원하는 85㎡ 이하 집</p>
        <Conditions side={result.national} input={input} name="국민주택" />
      </section>
      <section className="housing-answer">
        <h3>민영주택</h3>
        <p className="tool-headline">
          <strong>{privately}</strong>
        </p>
        {privateMore.length > 0 && <p>{privateMore.join('. ')}.</p>}
        <p className="housing-note">국민주택이 아닌 집</p>
        <ResultTable
          caption={`면적별 예치금 · 주민등록 주소 ${residences[input.residence]} 기준 · 내 잔액 ${koreanWon(input.balance)}`}
          rows={result.private.areas.map((area) => [
            <>
              {areas[area.area]}
              <small>필요 {koreanWon(area.required)}</small>
            </>,
            <span className={area.met ? undefined : 'housing-unmet'}>
              {area.met ? '충족' : `${koreanWon(area.shortBy)} 모자람`}
            </span>,
          ])}
        />
        <Conditions side={privateSide} input={input} name="민영주택" />
      </section>
      <p className="tool-notice">
        기준일 {koreanDate(result.asOf)}. 실제로는 입주자모집공고일을 기준으로 봅니다. 1순위는 먼저
        신청할 수 있는 자격이며 당첨을 뜻하지 않습니다.
      </p>
    </>
  )
}

export default function RankTab({
  shared,
  onShared,
  form,
  onForm,
  answer,
  policy,
}: {
  shared: SharedForm
  onShared: (change: Partial<SharedForm>) => void
  form: RankForm
  onForm: (change: Partial<RankForm>) => void
  answer: Answer<RankInput, RankResult>
  policy: HousingPolicy | null
}) {
  const built = buildRank(shared, form)
  const { errorOf } = answer
  const regulated = form.region === 'REGULATED'
  const shown = answer.answer
  return (
    <div className="tool-layout">
      <CalculatorForm
        title="내 청약통장과 청약할 집"
        pending={answer.pending}
        onSubmit={() => void answer.submit(built)}
      >
        <DateField
          path="birthDate"
          label="생년월일"
          value={shared.birthDate}
          onChange={(birthDate) => onShared({ birthDate })}
          error={errorOf('birthDate')}
        />
        <DateField
          path="joinedOn"
          label="청약통장 가입일"
          value={shared.joinedOn}
          onChange={(joinedOn) => onShared({ joinedOn })}
          error={errorOf('joinedOn')}
        />
        <NumberField
          path="paidCount"
          label="납입한 횟수"
          unit="회"
          value={form.paidCount}
          onChange={(paidCount) => onForm({ paidCount })}
          help="미리 낸 회차는 약정일이 지나야 인정돼요."
          error={errorOf('paidCount')}
        />
        <NumberField
          path="balance"
          label="통장 잔액"
          unit="원"
          value={form.balance}
          onChange={(balance) => onForm({ balance })}
          help="지금까지 넣은 돈"
          error={errorOf('balance')}
          reading
        />
        <Question
          name="residence"
          legend="내 주민등록 주소는 어디인가요?"
          options={residences}
          value={form.residence}
          onChange={(residence) => onForm({ residence })}
          error={errorOf('residence')}
        >
          <p className="bank-application-help">
            민영주택에 필요한 예치금을 정해요. 청약할 집의 위치와는 상관없어요.
          </p>
        </Question>
        <Question
          name="region"
          legend="청약할 집은 어디에 있나요?"
          options={regions}
          value={form.region}
          onChange={(region) => onForm({ region })}
          error={errorOf('region')}
        >
          <p className="bank-application-help">
            1순위에 필요한 가입 기간을 정해요. 수도권은 서울·인천·경기예요.
          </p>
          {policy && (
            <details className="housing-details">
              <summary>규제지역이 어디인가요?</summary>
              <ul className="housing-areas">
                {policy.regulatedAreas.map((area) => (
                  <li key={area.name}>
                    {area.name} <small>{area.since}부터</small>
                  </li>
                ))}
              </ul>
              <p className="housing-note">확인일 {policy.checkedOn}</p>
            </details>
          )}
        </Question>
        <Question
          name="householdHomes"
          legend="우리 세대가 가진 집이 있나요?"
          options={homes}
          value={form.householdHomes}
          onChange={(householdHomes) => onForm({ householdHomes })}
          error={errorOf('householdHomes')}
        />
        {regulated && (
          <>
            <Question
              name="householdHead"
              legend="주민등록상 세대주인가요?"
              options={yesNo}
              value={form.householdHead}
              onChange={(householdHead) => onForm({ householdHead })}
              error={errorOf('householdHead')}
            />
            <Question
              name="wonWithin5Years"
              legend="최근 5년 안에 세대 중 청약에 당첨된 사람이 있나요?"
              options={yesNo}
              value={form.wonWithin5Years}
              onChange={(wonWithin5Years) => onForm({ wonWithin5Years })}
              error={errorOf('wonWithin5Years')}
            />
          </>
        )}
        <CalculationError
          error={answer.error}
          fields={[
            'birthDate',
            'joinedOn',
            'paidCount',
            'balance',
            'residence',
            'region',
            'householdHomes',
            ...(regulated ? ['householdHead', 'wonWithin5Years'] : []),
          ]}
        />
      </CalculatorForm>
      <ResultPanel
        pending={answer.pending}
        failed={!!answer.error}
        hasResult={!!shown}
        ruleVersion={shown?.result.ruleVersion}
      >
        {isChanged(built, shown?.input) && <ChangedNotice />}
        {shown && <RankAnswer {...shown} />}
      </ResultPanel>
      <AnswerStatus
        pending={answer.pending}
        text={
          shown
            ? `국민주택: ${rankAnswer(shown.result.national).join('. ')}. 민영주택: ${rankAnswer(shown.result.private).join('. ')}.`
            : ''
        }
      />
    </div>
  )
}
