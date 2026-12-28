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
function Home({
  steps = [],
  view = 'home',
}: {
  steps?: ((model: Model) => void)[]
  view?: 'home' | 'spending' | 'cards'
}) {
  const model = useReport()
  const [step, setStep] = useState(0)
  if (step < steps.length) {
    steps[step](model)
    setStep(step + 1)
  }
  return <Report view={view} model={model} />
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

describe('bank without any spending', () => {
  const quiet = { ...bank, items: bank.items.filter((item) => !item.counted) }
  const show = (spending: BankSpending, view: 'home' | 'spending' | 'cards') =>
    text(render(<Home view={view} steps={[(model) => model.loadBank(spending)]} />))

  it('still shows accounts, balances and income on the home screen', () => {
    const shown = show(quiet, 'home')
    expect(shown).toMatch(/계좌 1개의 잔액 합계 -120,000원/)
    expect(shown).toMatch(/들어온 돈 2,800,000원 나간 돈 0원 남은 돈 2,800,000원/)
    expect(shown).toContain('11월에 280만 원 남았어요')
    expect(shown).toContain('11월 지출이 없어요')
    expect(shown).not.toMatch(/샘플|NaN|카테고리별 지출/)
  })
  it('leaves spending and cards empty without sample numbers', () => {
    const spending = show(quiet, 'spending')
    expect(spending).toContain('11월 지출이 없어요')
    expect(spending).toMatch(/지출에서 뺀 내역 입금/)
    expect(spending).not.toMatch(/샘플|NaN|총 지출/)
    const cards = show(quiet, 'cards')
    expect(cards).toContain('11월에 카드로 쓴 내역이 없어요')
    expect(cards).not.toMatch(/샘플|NaN|절약/)
  })
  it('works without any item or card', () => {
    const empty = { ...bank, items: [], sources: bank.sources.slice(0, 2) }
    expect(show(empty, 'home')).toMatch(/12월 돈 흐름.*들어온 돈 0원 나간 돈 0원/)
    expect(show(empty, 'cards')).toContain('연결된 카드가 없어요')
  })
  it('lets own entries be added later', () => {
    const own = { '2026-12': [{ ...samples['2026-12'][0], day: 5, amount: 50_000 }] }
    const steps = [(m: Model) => m.loadBank(quiet), (m: Model) => void m.replace(own)]
    expect(text(render(<Home steps={steps} />))).toMatch(/12월 돈 흐름.*나간 돈 50,000원/)
  })
})

describe('account data stays in memory only', () => {
  /** What the app shows as each user in turn, without a reload in between. */
  function sites(users: (typeof auth.user)[]) {
    const shown: ReturnType<typeof App>[] = []
    function Visit() {
      // Two passes for each user: the app may settle its state in the first one.
      const [pass, setPass] = useState(0)
      const index = pass >> 1
      auth.user = users[index]
      shown[index] = App()
      if (pass + 1 < users.length * 2) setPass(pass + 1)
      return null
    }
    render(<Visit />)
    return shown
  }
  it('keeps savings inputs through a sign-in and forgets them after it ends', () => {
    const user = { id: 'u1', role: 'CUSTOMER' }
    const [guest, signedIn, still, out, other] = sites([null, user, { ...user }, null, user]).map(
      (site) => site.props.memory,
    )
    expect(signedIn).toBe(guest)
    expect(still).toBe(guest)
    expect(out).not.toBe(guest)
    expect(other).toBe(out)
  })
  it('forgets savings inputs when the bank is loaded again or unlinked', () => {
    let cleared = 0
    const counts: number[] = []
    function Visit() {
      const model = useReport(() => void cleared++)
      const [step, setStep] = useState(0)
      const act = [() => model.loadBank(bank), () => model.loadBank(bank), model.forgetBank][step]
      if (act) {
        act()
        counts.push(cleared)
        setStep(step + 1)
      }
      return null
    }
    render(<Visit />)
    expect(counts).toEqual([1, 2, 3])
  })
  it('disappears when the bank is unlinked', () => {
    const steps = [(m: Model) => m.loadBank(bank), (m: Model) => m.forgetBank()]
    const shown = text(render(<Home steps={steps} />))
    expect(shown).not.toMatch(/비밀 통장|120,000|777/)
    expect(shown).toMatch(/내 계좌 샘플/)
  })
  it('belongs to one user: signing out or switching accounts starts a new site', () => {
    const keys = sites([null, { id: 'u1', role: 'CUSTOMER' }, { id: 'u2', role: 'CUSTOMER' }]).map(
      (site) => site.key,
    )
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
  it('shows the same rate as the simulation screens', () => {
    const base = { ...account(0), kind: 'INSTALLMENT_SAVINGS' as const, annualRate: '2.000' }
    const housing = { ...base, kind: 'HOUSING_SUBSCRIPTION' as const, annualRate: '0.000' }
    const shown = (item: SimAccount) => view(sandbox([item]), true)
    const preferentials = [{ code: 'AUTO_TRANSFER' }] as SimAccount['preferentials']
    expect(shown({ ...housing, appliedRate: '2.300', preferentials: [] })).toContain(
      '청약통장 · 연 2.3% (지금 해지하면)',
    )
    expect(shown({ ...base, appliedRate: '4.000', preferentials })).toContain(
      '적금 · 연 4.0% (기본 2.0%)',
    )
    expect(shown(base)).toMatch(/적금 · 연 2\.0% (?!\()/)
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
