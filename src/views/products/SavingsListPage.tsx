import { Link } from 'react-router-dom'
import './savings.css'

const copy = {
  deposits: { title: '예금', text: '목돈을 맡기고 만기에 이자를 받는 가상 상품입니다.' },
  savings: { title: '적금', text: '매달 조금씩 모아 목돈을 만드는 가상 상품입니다.' },
}

export default function SavingsListPage({ kind }: { kind: 'deposits' | 'savings' }) {
  return (
    <>
      <header className="page-title">
        <h1>{copy[kind].title}</h1>
        <p>{copy[kind].text}</p>
      </header>
      <div className="empty-state">
        <p>상품 목록을 준비하고 있습니다.</p>
        <Link to="/products" className="text-button">
          상품 홈으로
        </Link>
      </div>
    </>
  )
}
