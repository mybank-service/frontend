import { Link } from 'react-router-dom'
import AppIcon from '../../components/AppIcon'
import '../../styles/tools.css'
import '../../styles/bank-lab.css'
import './hub.css'

const groups = [
  {
    to: '/products/deposits',
    icon: 'shield',
    name: '예금',
    text: '목돈을 한 번에 맡기고 만기에 이자를 받는 가상 상품',
  },
  {
    to: '/products/savings',
    icon: 'calendar',
    name: '적금',
    text: '매달 조금씩 모아 목돈을 만드는 가상 상품',
  },
  {
    to: '/products/housing',
    icon: 'home',
    name: '주택청약',
    text: '청약 1순위와 가점 확인, 납입 이자 계산',
  },
  {
    to: '/products/youth',
    icon: 'sparkle',
    name: '청년',
    text: '청년미래적금 자격과 만기 금액 확인',
  },
  {
    to: '/products/loans',
    icon: 'document',
    name: '대출',
    text: '가상 대출의 금리와 한도 비교, 모의 신청',
  },
  {
    to: '/cards',
    icon: 'card',
    name: '카드',
    text: '내 소비에 맞는 가상 카드 혜택 비교',
  },
]

export default function ProductHubPage() {
  return (
    <>
      <header className="page-title">
        <h1>상품</h1>
        <p>모으고, 쓰고, 빌리는 상품을 한곳에서 살펴보세요. 실제로 가입되지는 않습니다.</p>
      </header>
      <Link to="/save" className="bank-lab-callout product-hub-save">
        <AppIcon name="target" size={26} />
        <span>
          <strong>남는 돈으로 얼마를 모을 수 있는지 보기</strong>
          <span>들어온 돈에서 쓴 돈을 빼고 저축할 금액을 찾아봅니다.</span>
        </span>
        <AppIcon name="chevron" size={18} />
      </Link>
      <ul className="tools-hub product-hub" aria-label="상품 종류">
        {groups.map((group) => (
          <li key={group.to}>
            <Link to={group.to}>
              <AppIcon name={group.icon} size={24} />
              <strong>{group.name}</strong>
              <span>{group.text}</span>
              <span className="product-hub-enter">
                들어가기
                <AppIcon name="chevron" size={14} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
