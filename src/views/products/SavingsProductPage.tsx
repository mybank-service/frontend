import { Link } from 'react-router-dom'
import './savings.css'

const copy = {
  deposits: { title: '예금 상품', back: '예금 목록으로' },
  savings: { title: '적금 상품', back: '적금 목록으로' },
}

export default function SavingsProductPage({ kind }: { kind: 'deposits' | 'savings' }) {
  return (
    <>
      <header className="page-title">
        <h1>{copy[kind].title}</h1>
        <p>가상 상품의 금리와 조건을 안내합니다.</p>
      </header>
      <div className="empty-state">
        <p>상품 정보를 준비하고 있습니다.</p>
        <Link to={`/products/${kind}`} className="text-button">
          {copy[kind].back}
        </Link>
      </div>
    </>
  )
}
