import { Link } from 'react-router-dom'
import type { MonthFlow } from '../../lib/monthFlow'
import './save.css'

export default function SavePage(_: { flow?: MonthFlow }) {
  return (
    <>
      <header className="page-title">
        <h1>저축 추천</h1>
        <p>남는 돈으로 얼마를 모을 수 있는지 알아봅니다.</p>
      </header>
      <div className="empty-state">
        <p>저축 추천을 준비하고 있습니다.</p>
        <Link to="/products" className="text-button">
          상품 홈으로
        </Link>
      </div>
    </>
  )
}
