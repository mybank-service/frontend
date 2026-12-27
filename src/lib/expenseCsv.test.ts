import { describe, expect, it } from 'vitest'
import { exampleCsv, parseExpenses } from './expenseCsv'

const HEADER = '날짜,항목,카테고리,금액'
const csv = (...rows: string[]) => [HEADER, ...rows].join('\n')

function errorOf(text: string): string {
  try {
    parseExpenses(text)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error('expected the CSV to be rejected')
}

describe('parseExpenses', () => {
  it('groups rows by month and takes the day from the date', () => {
    const result = parseExpenses(
      csv(
        '2026-10-02,동네 마트,식비,48500',
        '2026-11-30,버스,교통,1500',
        '2026-10-09,지하철,교통,1550',
      ),
    )
    expect(Object.keys(result)).toEqual(['2026-10', '2026-11'])
    expect(result['2026-10']).toEqual([
      { id: expect.any(String), day: 2, category: '식비', merchant: '동네 마트', amount: 48500 },
      { id: expect.any(String), day: 9, category: '교통', merchant: '지하철', amount: 1550 },
    ])
    expect(result['2026-11']).toHaveLength(1)
  })

  it('gives every row its own id, even for identical rows', () => {
    const row = '2026-10-02,버스,교통,1500'
    const ids = parseExpenses(csv(row, row))['2026-10'].map((expense) => expense.id)
    expect(new Set(ids).size).toBe(2)
  })

  it('accepts a BOM, CRLF and trailing newlines', () => {
    const text = `\uFEFF${HEADER}\r\n2026-10-02,버스,교통,1500\r\n\r\n`
    expect(parseExpenses(text)['2026-10']).toHaveLength(1)
  })

  it('reads quoted commas and thousands separators', () => {
    const [expense] = parseExpenses(csv('2026-10-02,"선물, 포장","기타","1,234,500"'))['2026-10']
    expect(expense).toMatchObject({ merchant: '선물, 포장', category: '기타', amount: 1234500 })
  })

  it.each(['2000-01-01', '2024-02-29', '2099-12-31'])('accepts the date %s', (date) => {
    expect(parseExpenses(csv(`${date},버스,교통,1500`))[date.slice(0, 7)]).toHaveLength(1)
  })

  it.each([
    '1999-12-31',
    '2100-01-01',
    '2026-02-29',
    '2026-04-31',
    '2026-00-10',
    '2026-13-01',
    '2026-10-00',
    '2026-1-2',
    '2026/10/02',
    '',
  ])('rejects the date "%s"', (date) => {
    expect(errorOf(csv(`${date},버스,교통,1500`))).toMatch(/^2번째 줄: 날짜/)
  })

  it.each(['가', '가'.repeat(24), '24시 편의점', 'A&B (본점)'])(
    'accepts the label "%s"',
    (label) => {
      expect(parseExpenses(csv(`2026-10-02,${label},식비,1000`))['2026-10'][0].merchant).toBe(label)
    },
  )

  it.each([
    '',
    ' ',
    '가'.repeat(25),
    '=SUM(A1)',
    '+마트',
    '-마트',
    '@마트',
    '마\t트',
    '마\u0000트',
    '마\u202E트',
    '"마""트"',
    '이체 12345',
    '010-1234-5678',
    '1234 5678',
  ])('rejects the label %j', (label) => {
    expect(errorOf(csv(`2026-10-02,${label},식비,1000`))).toMatch(/^2번째 줄: 항목/)
  })

  it.each(['1', '100000000', '"100,000,000"'])('accepts the amount %s', (amount) => {
    expect(parseExpenses(csv(`2026-10-02,마트,식비,${amount}`))['2026-10']).toHaveLength(1)
  })

  it.each([
    '',
    '0',
    '-100',
    '10.5',
    '1e3',
    '100원',
    '0100',
    '100000001',
    '9'.repeat(400),
    '"1,00"',
    '"1234,567"',
  ])('rejects the amount %s', (amount) => {
    expect(errorOf(csv(`2026-10-02,마트,식비,${amount}`))).toMatch(/^2번째 줄: 금액/)
  })

  it('rejects unknown categories', () => {
    expect(errorOf(csv('2026-10-02,마트,여행,1000'))).toMatch(/^2번째 줄: 카테고리/)
  })

  it.each(['2026-10-02,마트,식비', '2026-10-02,마트,식비,1000,메모', '2026-10-02,마트,식비,1,000'])(
    'rejects the wrong number of columns: %s',
    (row) => {
      expect(errorOf(csv(row))).toMatch(/^2번째 줄: 열은 4개/)
    },
  )

  it.each([
    '2026-10-02,"마트,식비,1000',
    '2026-10-02,"마트"점,식비,1000',
    '2026-10-02,마"트,식비,1000',
  ])('rejects broken quotes: %s', (row) => {
    expect(errorOf(csv(row))).toMatch(/^2번째 줄: 큰따옴표/)
  })

  it.each([
    '',
    '항목,날짜,카테고리,금액',
    '"날짜,항목,카테고리,금액"',
    `${HEADER},메모`,
    '2026-10-02,마트,식비,1000',
  ])('rejects the header "%s"', (header) => {
    expect(errorOf(`${header}\n2026-10-02,마트,식비,1000`)).toMatch(/^1번째 줄: 첫 줄은/)
  })

  it('rejects empty input and a file without rows', () => {
    expect(errorOf('')).toMatch(/^1번째 줄/)
    expect(errorOf(`${HEADER}\n`)).toMatch(/^2번째 줄: 가져올/)
  })

  it('rejects text that was not UTF-8', () => {
    expect(errorOf(csv('2026-10-02,\uFFFD\uFFFD,식비,1000'))).toMatch(/^2번째 줄: .*UTF-8/)
  })

  it('allows 1000 rows and rejects 1001', () => {
    const rows = Array.from({ length: 1000 }, () => '2026-10-02,버스,교통,1500')
    expect(parseExpenses(csv(...rows))['2026-10']).toHaveLength(1000)
    expect(errorOf(csv(...rows, rows[0]))).toMatch(/^1002번째 줄: .*1000건/)
  })

  it('reports the failing line without repeating its content', () => {
    const message = errorOf(csv('2026-10-02,버스,교통,1500', '', '2026-10-03,비밀상점,식비,1000'))
    expect(message).toMatch(/^3번째 줄/)

    const secret = errorOf(csv('2026-10-02,버스,교통,1500', '2026-10-03,비밀상점 98765,식비,1000'))
    expect(secret).toMatch(/^3번째 줄/)
    expect(secret).not.toContain('비밀상점')
    expect(secret).not.toContain('98765')
  })
})

describe('exampleCsv', () => {
  it('is importable and covers two consecutive months', () => {
    const result = parseExpenses(exampleCsv)
    expect(Object.keys(result)).toEqual(['2026-10', '2026-11'])
    expect(Object.values(result).flat()).toHaveLength(9)
  })
})
