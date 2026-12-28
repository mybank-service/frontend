import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  calculateRank,
  calculateSavings,
  calculateScore,
  emptyRank,
  emptySaving,
  emptyScore,
  emptyShared,
  fetchHousingPolicy,
  type HousingPolicy,
} from '../../lib/housing'
import ErrorNotice from '../../components/ErrorNotice'
import Guide from './housing/Guide'
import RankTab from './housing/RankTab'
import SavingTab from './housing/SavingTab'
import ScoreTab from './housing/ScoreTab'
import { useAnswer } from './housing/parts'
import '../../styles/banking-products.css'
import '../../styles/tools.css'
import './housing.css'

const tabs = [
  { id: 'rank', label: '1순위인가요?' },
  { id: 'score', label: '내 가점은?' },
  { id: 'saving', label: '넣으면 얼마가 되나요?' },
]

/**
 * Everything typed here lives in this component: switching tabs keeps it, leaving the page drops it.
 * Only the tab name goes into the address.
 */
export default function HousingPage() {
  const [search] = useSearchParams()
  const tab = tabs.find(({ id }) => id === search.get('tab'))?.id ?? 'rank'
  const [policy, setPolicy] = useState<HousingPolicy | null>(null)
  const [policyError, setPolicyError] = useState<unknown>(null)
  const [reload, setReload] = useState(0)
  const [shared, setShared] = useState(emptyShared)
  const [rank, setRank] = useState(emptyRank)
  const [score, setScore] = useState(emptyScore)
  const [saving, setSaving] = useState(emptySaving)
  const rankAnswer = useAnswer(calculateRank)
  const scoreAnswer = useAnswer(calculateScore)
  const savingAnswer = useAnswer(calculateSavings)
  useEffect(() => {
    const controller = new AbortController()
    setPolicyError(null)
    fetchHousingPolicy(controller.signal)
      .then(setPolicy)
      .catch((cause) => {
        if (!controller.signal.aborted) setPolicyError(cause)
      })
    return () => controller.abort()
  }, [reload])
  const onShared = (change: Partial<typeof shared>) => setShared((now) => ({ ...now, ...change }))
  return (
    <div className="housing">
      <header className="page-title">
        <div>
          <h1>주택청약</h1>
          <p>1순위인지, 가점이 몇 점인지, 넣으면 얼마가 되는지 확인하세요.</p>
        </div>
      </header>
      <nav className="tool-tabs housing-tabs" aria-label="주택청약 계산 선택">
        {tabs.map(({ id, label }) => (
          <Link
            key={id}
            to={`?tab=${id}`}
            replace
            state={{ keepScroll: true }}
            className={id === tab ? 'active' : undefined}
            aria-current={id === tab ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <p className="housing-note housing-privacy">
        입력한 내용은 저장하지 않으며 이 화면을 떠나면 사라집니다.
      </p>
      {tab === 'rank' && (
        <RankTab
          shared={shared}
          onShared={onShared}
          form={rank}
          onForm={(change) => setRank((now) => ({ ...now, ...change }))}
          answer={rankAnswer}
          policy={policy}
        />
      )}
      {tab === 'score' && (
        <ScoreTab
          shared={shared}
          onShared={onShared}
          form={score}
          onForm={(change) => setScore((now) => ({ ...now, ...change }))}
          answer={scoreAnswer}
        />
      )}
      {tab === 'saving' && (
        <SavingTab
          form={saving}
          onForm={(change) => setSaving((now) => ({ ...now, ...change }))}
          answer={savingAnswer}
          policy={policy}
        />
      )}
      <section className="housing-guide" aria-labelledby="housing-guide-title">
        <h2 id="housing-guide-title">안내</h2>
        {policy ? (
          <Guide policy={policy} />
        ) : policyError ? (
          <>
            <ErrorNotice error={policyError} message="제도 안내를 불러오지 못했습니다." />
            <button
              type="button"
              className="button button-outline"
              onClick={() => setReload((count) => count + 1)}
            >
              다시 불러오기
            </button>
            <p>실제 가입과 청약 가능 여부는 취급 은행과 청약홈에서 확인하세요.</p>
          </>
        ) : (
          <p role="status">제도 안내를 불러오는 중입니다.</p>
        )}
      </section>
    </div>
  )
}
