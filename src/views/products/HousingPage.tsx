import { Link } from 'react-router-dom'
import './housing.css'

export default function HousingPage() {
  return (
    <>
      <header className="page-title">
        <h1>주택청약</h1>
        <p>주택청약 제도와 가입 조건을 안내합니다.</p>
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
