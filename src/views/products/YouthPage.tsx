import { Link } from 'react-router-dom'
import './youth.css'

export default function YouthPage() {
  return (
    <>
      <header className="page-title">
        <h1>청년 상품</h1>
        <p>청년을 위한 저축 제도와 자격을 안내합니다.</p>
      </header>
      <div className="empty-state">
        <p>제도 안내를 준비하고 있습니다.</p>
        <Link to="/products" className="text-button">
          상품 홈으로
        </Link>
      </div>
    </>
  )
}
