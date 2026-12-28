import { useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { BankSpending } from '../../lib/bankLink'
import type { Sandbox, SimAccount } from '../../lib/simulation'
import { samples } from '../../lib/spending'
import { AccountList, SimulationView } from './Accounts'
import Report, { useReport } from './Report'

const auth = vi.hoisted(() => ({ user: null as { id: string; role: string } | null }))
vi.mock('../../stores/auth', () => ({ useAuth: () => auth }))
beforeEach(() => {
  auth.user = null
})

const render = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')

const bank: BankSpending = {
  from: '2026-08-01',
  to: '2026-12-27',
  sources: [
    {
      id: 'A',
      type: 'ACCOUNT',
      label: '비밀 통장',
      institution: '햇살은행',
      maskedNumber: '110-***-***777',
      coveredThrough: '2026-12-27',
      balance: -120_000,
    },
    { id: 'B', type: 'ACCOUNT', label: '저축 통장', coveredThrough: '2026-12-27', balance: null },
    { id: 'C', type: 'CARD', label: '구름카드', coveredThrough: '2026-11-30', balance: null },
  ],
  items: [
    ['A', '2026-11-25', 'IN', 2_800_000, 'INCOME'],
    ['C', '2026-11-03', 'OUT', 1_900_000, null],
    ['A', '2026-12-01', 'OUT', 500_000, null],
  ].map(([sourceId, date, direction, amount, excludedReason], i) => ({
    id: String(i),
    sourceId,
    date,
    time: '09:00:00',
    description: '가게',
    direction,
    amount,
    counted: !excludedReason,
    excludedReason,
  })) as BankSpending['items'],
}

type Model = ReturnType<typeof useReport>
/** 단계마다 한 가지 일을 하고, 모두 끝난 뒤의 홈을 그린다. */
function Home({ steps = [] }: { steps?: ((model: Model) => void)[] }) {
  const model = useReport()
  const [step, setStep] = useState(0)
  if (step < steps.length) {
    steps[step](model)
    setStep(step + 1)
  }
  return <Report view="home" model={model} />
}

describe('home', () => {
  it('starts with the accounts, then the flow, savings, spending and the card', () => {
    const html = render(<Home />)
    const order = ['내 계좌', '12월 돈 흐름', 'save-line', '월 총 지출', 'class="mb-panel pick']
    const places = order.map((part) => html.indexOf(part))
    expect(places).not.toContain(-1)
    expect(places).toEqual([...places].sort((a, b) => a - b))
    expect(html).not.toContain('소비 리포트')
  })

  it('shows labelled sample accounts and a way to connect to a visitor', () => {
    const html = render(<Home />)
    expect(text(html)).toMatch(/내 계좌 샘플/)
    expect(text(html)).toContain('4,680,000원')
    expect(html).toContain('href="/login?redirect=%2Fmy"')
    expect(text(html)).toContain('샘플 기준 11월')
  })

  it('mixes no sample account or income into own entries', () => {
    const own = { '2026-11': [{ ...samples['2026-11'][0], amount: 50_000 }] }
    const shown = text(render(<Home steps={[(model) => void model.replace(own)]} />))
    expect(shown).toContain('은행을 연결하면 내 계좌와 잔액이')
    expect(shown).toMatch(/들어온 돈 알 수 없음 나간 돈 50,000원 남은 돈 알 수 없음/)
    expect(shown).not.toMatch(/샘플|햇살은행|만 원 남았어요/)
  })

  it('shows loaded balances with a negative one and says what is missing', () => {
    const shown = text(render(<Home steps={[(model) => model.loadBank(bank)]} />))
    expect(shown).toMatch(/계좌 1개의 잔액 합계 -120,000원/)
    expect(shown).toContain('잔액을 받지 못한 계좌 1개는 합계에서 뺐어요')
    expect(shown).toContain('잔액을 받지 못했어요')
    expect(shown).toContain('110-***-***777')
    expect(shown).toMatch(/구름카드 11월 30일까지 내역/)
    expect(shown).toMatch(/들어온 돈 2,800,000원 나간 돈 1,900,000원 남은 돈 900,000원/)
    expect(shown).toContain('11월에 90만 원 남았어요')
    expect(shown).not.toContain('샘플')
  })

  it('warns that the money left looks too large before the card bill arrives', () => {
    const steps = [(m: Model) => m.loadBank(bank), (m: Model) => m.select('2026-12')]
    const shown = text(render(<Home steps={steps} />))
    expect(shown).toContain('카드 내역이 11월 30일까지라 남은 돈이 실제보다 많아 보일 수 있어요')
    expect(shown).toContain('11월에 90만 원 남았어요')
  })
})

describe('account data stays in memory only', () => {
  it('disappears when the bank is unlinked', () => {
    const steps = [(m: Model) => m.loadBank(bank), (m: Model) => m.forgetBank()]
    const shown = text(render(<Home steps={steps} />))
    expect(shown).not.toMatch(/비밀 통장|120,000|777/)
    expect(shown).toMatch(/내 계좌 샘플/)
  })
  it('belongs to one user: signing out or switching accounts starts a new site', () => {
    const keyFor = (user: typeof auth.user) => {
      auth.user = user
      return App().key
    }
    const keys = [null, { id: 'u1', role: 'CUSTOMER' }, { id: 'u2', role: 'CUSTOMER' }].map(keyFor)
    expect(new Set(keys).size).toBe(3)
  })
})

describe('account list', () => {
  it('handles a server without balances', () => {
    const sources = bank.sources.map(({ balance: _, ...source }) => source)
    const shown = text(render(<AccountList sources={sources} />))
    expect(shown).toContain('합계를 내지 못했어요')
    expect(shown).not.toMatch(/NaN|undefined|0원/)
  })
  it('says so when only cards are connected', () => {
    const shown = text(render(<AccountList sources={bank.sources.slice(2)} />))
    expect(shown).toContain('연결된 계좌가 없어요')
  })
})

describe('simulation accounts', () => {
  const account = (id: number, status: SimAccount['status'] = 'ACTIVE') =>
    ({
      id: 's' + id,
      kind: id ? 'TIME_DEPOSIT' : 'PARKING',
      name: '모의 계좌 ' + id,
      annualRate: '3.100',
      maturityDate: id ? '2027-12-01' : null,
      balance: 1_000_000,
      status,
    }) as SimAccount
  const view = (state: Parameters<typeof SimulationView>[0]['state'], home: boolean) =>
    text(render(<SimulationView state={state} home={home} onRetry={() => {}} />))
  const sandbox = (accounts: SimAccount[]) => ({ accounts }) as Sandbox

  it('is labelled, keeps closed accounts out and stays short on the home screen', () => {
    const state = sandbox([0, 1, 2, 3, 4].map((id) => account(id, id === 1 ? 'MATURED' : 'ACTIVE')))
    const home = view(state, true)
    expect(home).toContain('모의 운용')
    expect(home).toContain('은행 잔액과 합치지 않아요')
    expect(home).toContain('모의 운용 계좌 1개 더 보기')
    expect(home).not.toMatch(/모의 계좌 [14]/)
    expect(view(state, false)).toMatch(/모의 계좌 4 .*만기 2027.12.01/)
  })
  it('tells about a failure on both screens', () => {
    for (const home of [true, false])
      expect(view('error', home)).toContain('모의 운용 계좌를 불러오지 못했어요')
  })
  it('invites to start only on the account screen', () => {
    expect(view('none', true).trim()).toBe('')
    expect(view('none', false)).toContain('모의 운용 시작하기')
    expect(view(sandbox([account(0)]), false)).toContain('아직 가입한 예금이나 적금이 없어요')
  })
})
