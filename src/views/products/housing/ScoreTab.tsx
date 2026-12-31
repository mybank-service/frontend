import {
  buildScore,
  koreanDate,
  monthsText,
  nextScores,
  type ScoreForm,
  type ScoreInput,
  type ScoreResult,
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

export function ScoreAnswer({ input, result }: { input: ScoreInput; result: ScoreResult }) {
  const { homeless, dependents, account } = result
  const next = nextScores(result)
  return (
    <>
      <p className="tool-headline">
        <strong>
          {result.total}점 / {result.max}점
        </strong>
      </p>
      {homeless.reason === 'OWNS_HOME' && (
        <p className="housing-callout">
          세대에 집을 가진 사람이 있어 무주택 점수가 0점이에요. 이때는 원칙적으로 가점제가 아니라
          추첨으로 신청해요.
        </p>
      )}
      {homeless.reason === 'UNDER_30_SINGLE' && (
        <p className="housing-callout">
          무주택 기간은 만 30세가 되는 날부터 세요. 그 전에 결혼하면 혼인신고일부터 세요. 아직
          그날이 오지 않아 무주택 점수가 0점이에요.
        </p>
      )}
      <ResultTable
        caption={`${koreanDate(result.asOf)} 기준`}
        rows={[
          [
            <>
              무주택 기간
              {!homeless.reason && homeless.from && homeless.months !== null && (
                <small>
                  {koreanDate(homeless.from)}부터 {monthsText(homeless.months)}
                </small>
              )}
            </>,
            `${homeless.score}점 / ${homeless.max}점`,
          ],
          [
            <>
              부양가족
              <small>{dependents.count}명</small>
            </>,
            `${dependents.score}점 / ${dependents.max}점`,
          ],
          [
            <>
              청약통장
              <small>
                {koreanDate(account.countedFrom)}부터 {monthsText(account.months)}
              </small>
              {account.spouse > 0 && (
                <small>
                  내 통장 {account.own}점, 배우자 통장 {account.spouse}점 (합쳐서 {account.max}
                  점까지)
                </small>
              )}
            </>,
            `${account.score}점 / ${account.max}점`,
          ],
        ]}
      />
      {account.countedFrom !== input.joinedOn && (
        <p className="housing-note">
          미성년일 때 가입한 기간은 일부만 인정돼서 가입일보다 늦은 날부터 셌어요.
        </p>
      )}
      <div className="tool-explain">
        <h3>다음에 점수가 오르는 날</h3>
        {next.length ? (
          next.map(({ label, on, score }) => (
            <p key={label}>
              <strong>{koreanDate(on)}</strong> {label} {score}점
            </p>
          ))
        ) : (
          <p>날짜가 지나서 더 오를 점수는 없어요.</p>
        )}
      </div>
    </>
  )
}

export default function ScoreTab({
  shared,
  onShared,
  form,
  onForm,
  answer,
}: {
  shared: SharedForm
  onShared: (change: Partial<SharedForm>) => void
  form: ScoreForm
  onForm: (change: Partial<ScoreForm>) => void
  answer: Answer<ScoreInput, ScoreResult>
}) {
  const built = buildScore(shared, form)
  const { errorOf } = answer
  const shown = answer.answer
  const askOwned = form.householdOwnsHome === 'NO'
  const askHomeless = askOwned && form.ownedBefore === 'YES'
  const married = form.married === 'YES'
  const askSpouse = married && form.spouseAccount === 'YES'
  return (
    <div className="tool-layout">
      <CalculatorForm
        title="나와 우리 세대"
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
        <Question
          name="householdOwnsHome"
          legend="지금 우리 세대에 집을 가진 사람이 있나요?"
          options={yesNo}
          value={form.householdOwnsHome}
          onChange={(householdOwnsHome) => onForm({ householdOwnsHome })}
          error={errorOf('householdOwnsHome')}
        />
        {askOwned && (
          <Question
            name="ownedBefore"
            legend="나나 배우자가 집을 가진 적이 있나요?"
            options={yesNo}
            value={form.ownedBefore}
            onChange={(ownedBefore) => onForm({ ownedBefore })}
            error={errorOf('ownedBefore')}
          >
            <p className="bank-application-help">배우자가 결혼 전에 판 집은 빼요.</p>
          </Question>
        )}
        {askHomeless && (
          <DateField
            path="homelessSince"
            label="마지막으로 무주택이 된 날"
            value={form.homelessSince}
            onChange={(homelessSince) => onForm({ homelessSince })}
            error={errorOf('homelessSince')}
          />
        )}
        <Question
          name="married"
          legend="혼인신고를 했나요?"
          options={yesNo}
          value={form.married}
          onChange={(value) => onForm({ married: value })}
          error={errorOf('married')}
        />
        {married && (
          <>
            <DateField
              path="marriedOn"
              label="혼인신고일"
              value={form.marriedOn}
              onChange={(marriedOn) => onForm({ marriedOn })}
              error={errorOf('marriedOn')}
            />
            <Question
              name="spouseAccount"
              legend="배우자도 청약통장이 있나요?"
              options={yesNo}
              value={form.spouseAccount}
              onChange={(spouseAccount) => onForm({ spouseAccount })}
              error={errorOf('spouseAccount')}
            />
          </>
        )}
        {askSpouse && (
          <DateField
            path="spouseJoinedOn"
            label="배우자 통장 가입일"
            value={form.spouseJoinedOn}
            onChange={(spouseJoinedOn) => onForm({ spouseJoinedOn })}
            error={errorOf('spouseJoinedOn')}
          />
        )}
        <NumberField
          path="dependents"
          label="부양가족"
          unit="명"
          value={form.dependents}
          onChange={(dependents) => onForm({ dependents })}
          help="나는 빼고 세요. 없으면 0"
          error={errorOf('dependents')}
        />
        <details className="housing-details housing-form-details">
          <summary>누구까지 부양가족인가요?</summary>
          <ul>
            <li>배우자: 주민등록이 따로 있어도 세요.</li>
            <li>
              부모와 조부모(배우자 쪽 포함): 내가 세대주이고, 최근 3년 이상 계속 같은 등본에
              있으면서 함께 살아야 해요. 그분이나 그 배우자에게 집이 있으면 빼요.
            </li>
            <li>자녀: 미혼이고, 같은 등본에 있으면서 함께 살아야 해요.</li>
            <li>만 30세 이상 자녀: 최근 1년 이상 계속 같은 등본에 있어야 해요.</li>
          </ul>
        </details>
        <CalculationError
          error={answer.error}
          fields={[
            'birthDate',
            'joinedOn',
            'householdOwnsHome',
            'dependents',
            ...(askHomeless ? ['homelessSince'] : []),
            ...(married ? ['marriedOn'] : []),
            ...(askSpouse ? ['spouseJoinedOn'] : []),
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
        {shown && <ScoreAnswer {...shown} />}
      </ResultPanel>
      <AnswerStatus
        pending={answer.pending}
        text={shown ? `가점은 ${shown.result.max}점 중 ${shown.result.total}점이에요.` : ''}
      />
    </div>
  )
}
