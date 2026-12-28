import SourceList from '../../../components/SourceList'
import { koreanWon, rate } from '../../../lib/format'
import { koreanDate, type HousingPolicy } from '../../../lib/housing'

const upcomingText: Record<string, string> = {
  ADULT_CHILD_3_YEARS:
    '만 30세 이상 자녀를 부양가족으로 세려면 같은 등본에 있어야 하는 기간이 최근 1년에서 3년으로 늘어요.',
}

/** Misunderstandings that the official rules answer; every figure comes from the policy response. */
function myths({ deposit, youth, rates }: HousingPolicy): [myth: string, fact: string][] {
  const items: [string, string][] = [
    [
      `매달 ${koreanWon(deposit.maxMonthly)}을 넣으면 다 인정된다`,
      `국민주택에서는 월 ${koreanWon(deposit.nationalMonthlyCap)}까지만 인정돼요. 나머지는 민영주택 예치금과 이자에 도움이 돼요.`,
    ],
    [
      '목돈을 한 번에 넣으면 횟수도 바로 채워진다',
      `미리 내는 것은 ${deposit.prepayMax}회까지이고, 각 회차의 약정일이 와야 인정돼요.`,
    ],
    [
      '예치금은 사려는 집의 지역이 기준이다',
      '신청하는 사람의 주민등록 주소가 기준이에요. 집의 위치는 1순위에 필요한 가입 기간을 정해요.',
    ],
    [
      '어릴 때 가입하면 그 기간이 모두 인정된다',
      '미성년일 때의 기간과 횟수는 일부만 인정돼요. 가점 계산 결과에서 언제부터 셌는지 볼 수 있어요.',
    ],
    [
      `청년 통장에 가입하면 바로 ${rate(rates[rates.length - 1].youth)}%에 비과세다`,
      `이 금리는 2년 이상 유지하고 무주택이어야 받아요. 비과세는 총급여 ${koreanWon(youth.taxFreeSalaryMax)} 이하인 무주택 세대주나 그 배우자만 받을 수 있어요.`,
    ],
  ]
  if (!deposit.depositInsured)
    items.push([
      '은행에서 가입하니 예금자보호가 된다',
      '예금자보호 대상이 아니에요. 정부가 관리하는 주택도시기금의 재원이에요.',
    ])
  return items
}

export default function Guide({ policy }: { policy: HousingPolicy }) {
  return (
    <>
      <p>
        {!policy.deposit.depositInsured &&
          '청약통장은 예금자보호 대상이 아니며, 정부가 관리하는 주택도시기금의 재원입니다. '}
        실제 가입과 청약 가능 여부는 취급 은행과 청약홈에서 확인하세요.
      </p>
      <p className="housing-note">제도 확인일 {policy.checkedOn}</p>
      <details className="housing-details">
        <summary>자주 하는 오해</summary>
        <dl>
          {myths(policy).map(([myth, fact]) => (
            <div key={myth}>
              <dt>“{myth}”</dt>
              <dd>{fact}</dd>
            </div>
          ))}
        </dl>
      </details>
      {policy.upcoming.length > 0 && (
        <details className="housing-details">
          <summary>곧 바뀌는 것</summary>
          <ul>
            {policy.upcoming.map((item) => (
              <li key={item.code}>
                <strong>{koreanDate(item.effectiveOn)}</strong>{' '}
                {upcomingText[item.code] ?? '제도가 바뀔 예정이에요. 청약홈에서 확인하세요.'}
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="housing-details">
        <summary>여기서 다루지 않는 것</summary>
        <ul>
          <li>신혼부부, 생애최초 같은 특별공급. 이 화면은 일반공급만 봐요.</li>
          <li>위축지역의 1순위 조건</li>
          <li>지자체가 따로 늘린 1순위 기간</li>
          <li>예전에 당첨된 사람의 재당첨 제한</li>
        </ul>
      </details>
      <details className="housing-details">
        <summary>출처</summary>
        <SourceList
          sources={policy.sources.map((source) => ({
            title: source.title,
            publisher: `${source.publisher} · ${source.effectiveOn} 기준`,
            url: source.url,
            checkedOn: policy.checkedOn,
          }))}
        />
      </details>
    </>
  )
}
