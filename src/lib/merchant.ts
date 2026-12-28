import type { Category } from './spending'

/** 가게 이름 분류 규칙. 바꾸면 계약서와 README에 적은 정확도도 함께 고친다. */
export const MERCHANT_RULE = 'MERCHANT_CATEGORY_V1'

const words: Partial<Record<Category, string[]>> = {
  식비: (
    '마트 슈퍼 슈퍼마켓 편의점 식당 분식 국밥 한식 중식 일식 양식 치킨 피자 파스타 스테이크 ' +
    '횟집 초밥 마라탕 삼겹살 갈비 고기 정육 족발 보쌈 김밥 국수 냉면 버거 반찬 청과 장보기'
  ).split(' '),
  쇼핑: (
    '마켓 쇼핑 백화점 아울렛 서점 문구 의류 외투 패션 옷 신발 화장품 스포츠 리빙 가구 가전 ' +
    '선물'
  ).split(' '),
  교통: '주유 주유소 충전소 지하철 버스 택시 열차 철도 항공 주차 주차장 톨게이트'.split(' '),
  카페: '카페 커피 베이커리 로스터 디저트 제과 케이크 도넛 찻집'.split(' '),
  생활: '약국 병원 의원 치과 세탁 통신 미용실 헤어 잡화 철물 관리비 도시가스 월세'.split(' '),
}

/**
 * 가게 이름에 든 가장 긴 낱말로 분류를 정한다.
 * 낱말이 없거나, 길이가 같은 낱말이 서로 다른 분류를 가리키면 추측하지 않고 undefined를 준다.
 */
export function categorize(merchant: string): Category | undefined {
  const name = merchant.replaceAll('스마트', '')
  let length = 0
  let found: Category | undefined
  for (const [category, list] of Object.entries(words) as [Category, string[]][]) {
    const longest = Math.max(...list.map((word) => (name.includes(word) ? word.length : 0)))
    if (longest > length) {
      length = longest
      found = category
    } else if (longest === length) {
      found = undefined
    }
  }
  return found
}
