import { rate } from '../../lib/format'
import type { Labeled, Sandbox, SimAccount } from '../../lib/simulation'
import {
  lostFullPayment,
  preferentialGuide,
  preferentialName,
  preferentialStatus,
} from '../../lib/simulationProducts'
import '../../styles/simulation.css'

function Row({ code, extra, state }: { code: string; extra: string; state: Labeled }) {
  return (
    <span className="sim-preferential-head">
      <strong>{preferentialName(code)}</strong> +{rate(extra)}%p
      <span className={`sim-badge tone-${state.tone}`}>{state.label}</span>
    </span>
  )
}

/** Before joining: which conditions this sandbox can meet, and why. */
export function PreferentialGuide({
  preferentials,
  sandbox,
}: {
  preferentials: { code: string; rate: string }[]
  sandbox: Pick<Sandbox, 'monthlyIncome' | 'accounts'>
}) {
  return (
    <ul className="sim-preferentials">
      {preferentials.map((item) => {
        const guide = preferentialGuide(item, sandbox)
        return (
          <li key={item.code}>
            <Row code={item.code} extra={item.rate} state={guide} />
            <span>{guide.reason}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** After joining: the conditions exactly as the server judged them. */
export function PreferentialResult({ account }: { account: SimAccount }) {
  if (!account.preferentials?.length) return null
  if (account.status === 'CLOSED_EARLY')
    return <p className="sim-help">중도해지해서 우대금리를 받지 못했어요.</p>
  return (
    <>
      <ul className="sim-preferentials">
        {account.preferentials.map((item) => (
          <li key={item.code}>
            <Row code={item.code} extra={item.rate} state={preferentialStatus(item.status)} />
          </li>
        ))}
      </ul>
      <LostFullPayment account={account} />
    </>
  )
}

export function LostFullPayment({ account }: { account: SimAccount }) {
  if (!lostFullPayment(account)) return null
  const extra = account.preferentials?.find(({ code }) => code === 'FULL_PAYMENT')?.rate ?? '0'
  return (
    <p className="sim-missed sim-lost">
      미납이 있어 빠짐없이 납입 우대 {rate(extra)}%p가 사라졌어요.
    </p>
  )
}
