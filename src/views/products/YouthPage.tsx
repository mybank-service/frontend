import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import ErrorNotice from '../../components/ErrorNotice'
import SourceList from '../../components/SourceList'
import { brand } from '../../lib/brand'
import { koreanWon } from '../../lib/format'
import {
  combinationLabels,
  fetchYouthPolicy,
  koreanDate,
  otherFacts,
  recruitmentText,
  seoulToday,
  type YouthPolicy,
} from '../../lib/youth'
import YouthEligibility from './YouthEligibility'
import YouthMaturity from './YouthMaturity'
import '../../styles/banking-products.css'
import '../../styles/tools.css'
import '../../styles/bank-lab.css'
import './youth.css'

export default function YouthPage() {
  const [policy, setPolicy] = useState<YouthPolicy | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError(null)
    fetchYouthPolicy(controller.signal)
      .then(setPolicy)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause)
      })
    return () => controller.abort()
  }, [reload])
  return (
    <>
      <header className="page-title">
        <h1>청년 상품</h1>
        <p>나라가 돈을 얹어 주는 청년 적금을 들 수 있는지, 얼마를 받는지 확인해 보세요.</p>
      </header>
      {policy ? (
        <YouthGuide policy={policy} />
      ) : error ? (
        <>
          <ErrorNotice error={error} />
          <button
            type="button"
            className="button button-outline"
            onClick={() => setReload((count) => count + 1)}
          >
            다시 불러오기
          </button>
        </>
      ) : (
        <p className="empty-state" role="status">
          제도 정보를 불러오고 있어요.
        </p>
      )}
    </>
  )
}

export function YouthGuide({ policy }: { policy: YouthPolicy }) {
  const [percent, setPercent] = useState<number | null>(null)
  const { future, leap } = policy
  const recruitment = recruitmentText(future.recruitment, seoulToday())
  return (
    <div className="youth-page">
      <section className="youth-status" aria-label="모집 상태">
        <p>
          {leap.name}는 {koreanDate(leap.joinEndedOn)}에 신규 가입이 끝났고, 지금은{' '}
          <b>{future.name}</b>이에요.
        </p>
        <strong>{recruitment.title}</strong>
        {recruitment.detail && <p>{recruitment.detail}</p>}
      </section>

      <section id="youth-eligibility" aria-labelledby="youth-eligibility-title">
        <h2 id="youth-eligibility-title">들 수 있나요?</h2>
        <YouthEligibility policy={policy} onPercent={setPercent} />
      </section>

      <section id="youth-maturity" aria-labelledby="youth-maturity-title">
        <h2 id="youth-maturity-title">얼마 받나요?</h2>
        <YouthMaturity policy={policy} percent={percent} />
      </section>

      <section aria-labelledby="youth-leap-title">
        <h2 id="youth-leap-title">이미 {leap.name}가 있다면</h2>
        <ul className="youth-points">
          <li>
            그대로 유지할 수 있어요. {leap.months}개월 동안 월 최대 {koreanWon(leap.monthlyMax)}까지
            넣어요.
          </li>
          <li>
            {leap.keepMonths}개월 이상 유지하면 중간에 해지해도{' '}
            {leap.keepTaxFree && '이자에 세금이 붙지 않고 '}정부 기여금의{' '}
            {leap.keepContributionPercent}%를 받아요.
          </li>
          <li>그 전에 해지하면 기여금이 없고 이자에 세금을 내요.</li>
        </ul>
        <details className="youth-details">
          <summary>{future.name}으로 갈아타려면</summary>
          <p>
            순서가 정해져 있어요. {leap.name}를 먼저 해지하면 갈아탈 수 없어요. 나이와 소득 조건은
            똑같이 봐요.
          </p>
          <ol>
            <li>모집 기간에 {future.name}을 신청해요.</li>
            <li>가입할 수 있다는 안내를 받아요.</li>
            <li>{future.name} 계좌를 열어요.</li>
            <li>같은 계좌 개설 기간 안에 {leap.name}를 특별중도해지해요.</li>
            <li>다음 영업일부터 {future.name}에 돈을 넣어요.</li>
          </ol>
          <p>다음 모집에서도 갈아탈 수 있는지는 아직 확인되지 않았어요.</p>
        </details>
      </section>

      <section aria-labelledby="youth-others-title">
        <h2 id="youth-others-title">함께 볼 것</h2>
        <ul className="youth-others">
          {policy.others.map((product) => {
            const pair = policy.combinations.find(
              ({ first, second }) => first.code === future.code && second.code === product.code,
            )
            return (
              <li key={product.code}>
                <div className="youth-other-title">
                  <h3>{product.name}</h3>
                  <span className={`status-badge${product.status === 'OPEN' ? '' : ' rejected'}`}>
                    {product.status === 'OPEN' ? '가입 가능' : '모집 끝남'}
                  </span>
                </div>
                <ul>
                  {product.code === 'MILITARY' && <li>군 복무 중에만 들 수 있어요</li>}
                  {otherFacts(product).map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
                <p>
                  {future.name}과 함께 가입:{' '}
                  <b>{combinationLabels[pair?.result ?? 'UNCONFIRMED']}</b>
                </p>
                {product.code === 'YOUTH_HOUSING' && (
                  <Link to="/products/housing" className="text-button">
                    주택청약 보기
                    <AppIcon name="chevron" size={14} />
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
        <details className="youth-details">
          <summary>함께 가입할 수 있는지 모두 보기</summary>
          <table className="tool-table">
            <caption>확인 필요는 공식 안내에서 답을 찾지 못한 조합이에요.</caption>
            <thead>
              <tr>
                <th scope="col">조합</th>
                <th scope="col">함께 가입</th>
              </tr>
            </thead>
            <tbody>
              {policy.combinations.map(({ first, second, result }) => (
                <tr key={first.code + second.code}>
                  <th scope="row">
                    {first.name} + {second.name}
                  </th>
                  <td className="youth-nowrap">{combinationLabels[result]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <Link to="/products/savings/SAV_YOUTH" className="bank-lab-callout">
          <AppIcon name="calendar" size={26} />
          <span>
            <strong>{brand.name} 청년 첫 적금</strong>
            <span>정부 제도와 다른 {brand.name}의 가상 상품이에요. 정부 기여금이 없어요.</span>
          </span>
          <AppIcon name="chevron" size={18} />
        </Link>
      </section>

      <section aria-label="출처와 확인일">
        <p className="youth-note">
          확인일 {koreanDate(policy.checkedOn)}. 실제 가입 가능 여부는 서민금융진흥원과 취급
          은행에서 확인하세요.
        </p>
        <details className="youth-details">
          <summary>출처 {policy.sources.length}개</summary>
          <SourceList sources={policy.sources} />
        </details>
      </section>
    </div>
  )
}
