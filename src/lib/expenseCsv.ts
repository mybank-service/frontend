import { categories, type Expense } from './spending'

const HEADER = '날짜,항목,카테고리,금액'
const MAX_ROWS = 1000
const MAX_AMOUNT = 100_000_000

// Starts with a letter or digit, so a label can never be read as a spreadsheet formula.
const LABEL = /^[\p{L}\p{N}][\p{L}\p{N} .,&()·'/_-]{0,23}$/u
const AMOUNT = /^(?:[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/

// The BOM lets spreadsheet apps open the Korean text correctly.
export const exampleCsv: string =
  '\uFEFF' +
  [
    HEADER,
    '2026-10-01,가전,쇼핑,310000',
    '2026-10-02,동네 마트,식비,"48,500"',
    '2026-10-05,지하철,교통,1550',
    '2026-10-11,동네 카페,카페,4800',
    '2026-10-20,생활용품점,생활,"12,900"',
    '2026-11-03,동네 마트,식비,"152,300"',
    '2026-11-08,온라인 쇼핑,쇼핑,"35,000"',
    '2026-11-14,버스,교통,1500',
    '2026-11-25,"선물, 포장",기타,"20,000"',
  ].join('\r\n') +
  '\r\n'

// Messages carry the line number only, never the content of the file.
function fail(line: number, reason: string): never {
  throw new Error(`${line}번째 줄: ${reason}`)
}

function splitLine(line: string): string[] | null {
  const field = /(?:"([^"]*(?:""[^"]*)*)"|([^",]*))(,|$)/y
  const fields: string[] = []
  let match: RegExpExecArray | null
  do {
    match = field.exec(line)
    if (!match) return null
    fields.push(match[1]?.replaceAll('""', '"') ?? match[2] ?? '')
  } while (match[3] === ',')
  return fields
}

function isValidDate(value: string): boolean {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function isSafeLabel(value: string): boolean {
  if (!LABEL.test(value) || value.endsWith(' ')) return false
  // Separators are ignored so that split phone, card and account numbers are caught too.
  return !/\p{N}{5}/u.test(value.replace(/[^\p{L}\p{N}]/gu, ''))
}

function parseRow(text: string, line: number): { month: string; expense: Expense } {
  const fields = splitLine(text)
  if (!fields) fail(line, '큰따옴표 사용이 올바르지 않아요.')
  if (fields.length !== 4) {
    fail(line, '열은 4개여야 해요. 쉼표가 든 값은 큰따옴표로 감싸 주세요.')
  }

  const [date, merchant, categoryName, amountText] = fields
  if (!isValidDate(date)) {
    fail(line, '날짜는 2000~2099년의 실제 날짜를 YYYY-MM-DD 형식으로 적어 주세요.')
  }
  if (!isSafeLabel(merchant)) {
    fail(
      line,
      '항목은 글자나 숫자로 시작하는 1~24자로 적어 주세요. 특수 기호나 긴 숫자는 쓸 수 없어요.',
    )
  }
  const category = categories.find((name) => name === categoryName)
  if (!category) fail(line, `카테고리는 ${categories.join(', ')} 중 하나여야 해요.`)

  const amount = AMOUNT.test(amountText) ? Number(amountText.replaceAll(',', '')) : NaN
  if (!Number.isSafeInteger(amount) || amount > MAX_AMOUNT) {
    fail(line, '금액은 1원부터 1억 원까지의 정수로 적어 주세요.')
  }

  return {
    month: date.slice(0, 7),
    expense: {
      id: 'csv-' + line,
      day: Number(date.slice(8)),
      category,
      merchant,
      amount,
    },
  }
}

/** Parses a whole CSV file, or throws on the first problem so that nothing is partly imported. */
export function parseExpenses(text: string): Record<string, Expense[]> {
  const lines = text
    .replace(/^\uFEFF/, '')
    .normalize('NFC')
    .split(/\r\n|\n|\r/)
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()

  // Decoding a file that is not UTF-8 leaves replacement characters behind.
  const broken = lines.findIndex((line) => line.includes('\uFFFD'))
  if (broken !== -1) fail(broken + 1, '글자를 읽을 수 없어요. 파일을 UTF-8 CSV로 저장해 주세요.')

  const header = splitLine(lines[0] ?? '')
  if (header?.length !== 4 || header.join(',') !== HEADER) {
    fail(1, `첫 줄은 "${HEADER}"이어야 해요.`)
  }
  if (lines.length === 1) fail(2, '가져올 지출 내역이 없어요.')
  if (lines.length - 1 > MAX_ROWS) {
    fail(MAX_ROWS + 2, `한 번에 ${MAX_ROWS}건까지만 가져올 수 있어요.`)
  }

  const months: Record<string, Expense[]> = {}
  lines.slice(1).forEach((line, index) => {
    const { month, expense } = parseRow(line, index + 2)
    ;(months[month] ??= []).push(expense)
  })
  return months
}
