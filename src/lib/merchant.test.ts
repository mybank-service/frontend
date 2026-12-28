import { describe, expect, it } from 'vitest'
import { categorize } from './merchant'
import { samples } from './spending'

const rows = Object.values(samples).flat()
const mask = (name: string) => name.slice(0, -2) + '**'
/** 맞은 비율과, 다른 분류로 잘못 정한 이름. 모르는 이름은 화면처럼 기타로 본다. */
function measure(name: (merchant: string) => string) {
  const right = rows.filter((row) => (categorize(name(row.merchant)) ?? '기타') === row.category)
  const wrong = rows.filter((row) => {
    const found = categorize(name(row.merchant))
    return found && found !== row.category
  })
  return { accuracy: right.length / rows.length, wrong: wrong.map((row) => row.merchant) }
}

describe('categorize', () => {
  it.each([
    ['우리동네마트', '식비'],
    ['한빛주유소', '교통'],
    ['온마켓', '쇼핑'],
    ['모퉁이커피', '카페'],
    ['튼튼약국', '생활'],
  ])('reads the category word in %s', (name, category) => {
    expect(categorize(name)).toBe(category)
  })

  it('prefers the longer word', () => {
    expect(categorize('달빛슈퍼마켓')).toBe('식비')
    expect(categorize('든든병원주차장')).toBe('교통')
  })

  it('does not guess unknown, masked or ambiguous names', () => {
    expect(categorize('친구모임')).toBeUndefined()
    expect(categorize('우리동네**')).toBeUndefined()
    expect(categorize('버스카페')).toBeUndefined()
    expect(categorize('스마트소프트')).toBeUndefined()
    expect(categorize('')).toBeUndefined()
  })

  // 규칙을 정할 때 본 샘플이라 처음 보는 이름에서는 이보다 낮다.
  it('keeps its accuracy on the sample merchants', () => {
    const plain = measure((name) => name)
    const masked = measure(mask)
    expect(plain.accuracy).toBeGreaterThanOrEqual(0.95)
    expect(plain.wrong).toEqual([])
    // 끝 두 글자를 가리면 분류 낱말이 대부분 사라져 기타가 된다.
    expect(masked.accuracy).toBeGreaterThanOrEqual(0.19)
    expect(masked.wrong).toEqual([])
  })
})
