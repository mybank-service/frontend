import AppIcon from '../../components/AppIcon'
import {
  simulatedProductNotice,
  type SavingsPayment,
  type SavingsProduct,
} from '../../lib/savingsProducts'

const features: Record<string, string> = {
  PARKING: '언제든 넣고 뺄 수 있어요.',
  DEP_BASIC: '조건 없이 정해진 금리를 받아요.',
  DEP_FIRST: '처음 거래하면 금리를 더 받아요.',
  SAV_BASIC: '조건 없이 매달 같은 금액을 모아요.',
  SAV_SALARY: '월급 통장과 카드를 함께 쓰면 금리가 올라요.',
  SAV_FREE: '넣는 금액을 매달 바꿀 수 있어요.',
  SAV_SHORT: '짧게, 빠짐없이 모으면 금리가 올라요.',
  SAV_YOUTH: '청년만 가입할 수 있어요.',
}
export const paymentText: Record<SavingsPayment, string> = {
  ANYTIME: '언제든 넣고 빼요.',
  LUMP: '처음에 한 번 맡겨요.',
  FIXED: '매달 같은 금액을 넣어요.',
  FLEXIBLE: '넣는 금액을 매달 바꿀 수 있어요.',
}
/** One line about the product; a product added later falls back to how it is paid into. */
export const productFeature = (product: SavingsProduct) =>
  features[product.code] ?? paymentText[product.payment]

export function SavingsNotice({ checkedOn }: { checkedOn?: string }) {
  return (
    <aside className="bank-product-notice" aria-label="상품 안내">
      <AppIcon name="info" size={20} />
      <ul>
        <li>{simulatedProductNotice}</li>
        <li>
          금리와 우대 조건은 가정값이에요.
          {checkedOn && ` 금리 기준일은 ${checkedOn}이에요.`}
        </li>
      </ul>
    </aside>
  )
}
