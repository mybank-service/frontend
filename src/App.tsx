import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './stores/auth'
import BrandLogo, { BrandMark } from './components/BrandLogo'
import { brand } from './lib/brand'
import AppIcon from './components/AppIcon'
import ErrorNotice from './components/ErrorNotice'
import Report, { useReport } from './views/insights/Report'
const Academy = lazy(() => import('./views/HomePage'))
import './styles/legal.css'
import AdminAccessDenied from './components/AdminAccessDenied'
import {
  anchorId,
  destinationAfterAuthentication,
  isAdminPath,
  isProductsPath,
  loginPath,
} from './lib/navigation'
import { saveFlow } from './lib/accounts'
import { calculatorInfo, calculatorKinds } from './lib/learning'
import type { MatchMemory } from './lib/savingsMatch'
import { documentTitle, notFoundTitle, routeTitle } from './lib/pageTitle'
import { scrollToElementWhenReady } from './lib/scroll'
import RouteErrorBoundary from './components/RouteErrorBoundary'
// The home screen stays in the entry chunk; every other screen loads with its route.
const GuidePage = lazy(() => import('./views/GuidePage'))
const AuthPage = lazy(() => import('./views/AuthPage'))
const DashboardPage = lazy(() => import('./views/DashboardPage'))
const ProductsPage = lazy(() => import('./views/ProductsPage'))
const ProductPage = lazy(() => import('./views/ProductPage'))
const ProductHubPage = lazy(() => import('./views/products/ProductHubPage'))
const SavingsListPage = lazy(() => import('./views/products/SavingsListPage'))
const SavingsProductPage = lazy(() => import('./views/products/SavingsProductPage'))
const HousingPage = lazy(() => import('./views/products/HousingPage'))
const YouthPage = lazy(() => import('./views/products/YouthPage'))
const SavePage = lazy(() => import('./views/save/SavePage'))
const ApplicationPage = lazy(() => import('./views/ApplicationPage'))
const LoanPage = lazy(() => import('./views/LoanPage'))
const StaffPage = lazy(() => import('./views/StaffPage'))
const OpsDashboardPage = lazy(() => import('./views/OpsDashboardPage'))
const StaffReviewsPage = lazy(() => import('./views/StaffReviewsPage'))
const StaffReviewPage = lazy(() => import('./views/StaffReviewPage'))
const StaffLoansPage = lazy(() => import('./views/StaffLoansPage'))
const StaffLoanPage = lazy(() => import('./views/StaffLoanPage'))
const AdminProductsPage = lazy(() => import('./views/AdminProductsPage'))
const AdminProductNewPage = lazy(() => import('./views/AdminProductNewPage'))
const AdminProductPage = lazy(() => import('./views/AdminProductPage'))
const AdminPolicyPublishPage = lazy(() => import('./views/AdminPolicyPublishPage'))
const AdminAuditLogsPage = lazy(() => import('./views/AdminAuditLogsPage'))
const LearnPage = lazy(() => import('./views/LearnPage'))
const ConceptPage = lazy(() => import('./views/ConceptPage'))
const GlossaryPage = lazy(() => import('./views/GlossaryPage'))
const ToolsPage = lazy(() => import('./views/ToolsPage'))
const CalculatorPage = lazy(() => import('./views/tools/CalculatorPage'))
const StrategyPage = lazy(() => import('./views/StrategyPage'))
const BankLabPage = lazy(() => import('./views/BankLabPage'))
const StrategySavesPage = lazy(() => import('./views/StrategySavesPage'))
const StrategySavePage = lazy(() => import('./views/StrategySavePage'))
const StrategyComparePage = lazy(() => import('./views/StrategyComparePage'))
const SimulationPage = lazy(() => import('./views/SimulationPage'))
const SimulationAccountPage = lazy(() => import('./views/SimulationAccountPage'))
const SimulationHistoryPage = lazy(() => import('./views/SimulationHistoryPage'))
const SimulationReportPage = lazy(() => import('./views/SimulationReportPage'))
const AccountPage = lazy(() => import('./views/AccountPage'))
const LegalDocumentPage = lazy(() => import('./views/LegalDocumentPage'))
const AboutPage = lazy(() => import('./views/AboutPage'))
const NotFoundPage = lazy(() => import('./views/NotFoundPage'))
function Protected({
  children,
  staff = false,
  admin = false,
  anyRole = false,
}: {
  children: ReactNode
  staff?: boolean
  admin?: boolean
  anyRole?: boolean
}) {
  const { user } = useAuth()
  const location = useLocation()
  if (!user)
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    )
  if (anyRole) return children
  // Other roles see why instead of an empty redirect; the admin API is not called for them.
  if (admin) return user.role === 'ADMIN' ? children : <AdminAccessDenied role={user.role} />
  if (staff && user.role === 'CUSTOMER') return <Navigate to="/my" replace />
  if (!staff && user.role !== 'CUSTOMER') return <Navigate to="/staff" replace />
  return children
}
const adminRoute = (page: ReactNode) => <Protected admin>{page}</Protected>
export default function App() {
  const { user } = useAuth()
  const { key } = useLocation()
  const id = user?.id
  const [match, setMatch] = useState<{ id?: string; memory: MatchMemory; leftAt?: string }>({
    id,
    memory: {},
  })
  // Signing in keeps what a guest typed; a sign-out or an expired session clears it.
  if (match.id !== id)
    setMatch(match.id ? { id, memory: {}, leftAt: key } : { id, memory: match.memory })
  return <Site key={id ?? 'guest'} memory={match.memory} leftAt={match.leftAt} />
}
/** `leftAt` is the history entry that was open when the previous account was signed out. */
function Site({ memory, leftAt }: { memory: MatchMemory; leftAt?: string }) {
  const report = useReport(() => {
    memory.current = undefined
  })
  const { data, bank, merged } = report
  const flow = useMemo(() => saveFlow({ data, bank, merged }), [data, bank, merged])
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const { user, ready, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  // That entry can carry the previous account's amounts for a form to start from. The address
  // stays when nobody is signed in, because the same customer may sign in again and return to it.
  const shown =
    location.key === leftAt
      ? { ...location, search: user ? '' : location.search, state: null }
      : location
  useEffect(() => {
    // A sign-out that already moved on to another screen has replaced or left the entry. An entry
    // opened from outside has no key of its own; the router calls it `default`.
    if (location.key !== leftAt || (window.history.state?.key ?? 'default') !== leftAt) return
    const { pathname, search, hash } = shown
    void navigate({ pathname, search, hash }, { replace: true, state: null })
  }, [])
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<unknown>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const staff = !!user && user.role !== 'CUSTOMER'
  const admin = user?.role === 'ADMIN'
  const role = user
    ? { CUSTOMER: '고객', REVIEWER: '심사 담당자', ADMIN: '운영 관리자' }[user.role]
    : ''
  const reporting = ['/', '/spending', '/cards'].includes(location.pathname)
  const inProducts = isProductsPath(location.pathname)
  const knownTitle = routeTitle(location.pathname, location.search)
  // Other roles only see the access notice on an administrator path, so the title stays generic.
  const title = !knownTitle
    ? notFoundTitle
    : user && !admin && isAdminPath(location.pathname)
      ? '상품관리'
      : knownTitle
  // Search filters that rewrite the query string in place keep the reader's scroll position.
  const keepScroll = !!(location.state as { keepScroll?: boolean } | null)?.keepScroll
  useEffect(() => {
    document.title = documentTitle(title)
    setMenuOpen(false)
    if (!ready || keepScroll) return
    if (!location.hash) window.scrollTo(0, 0)
    else {
      // The screen may still be loading its chunk or data, so wait for the anchor to appear.
      const id = anchorId(location.hash)
      if (id) return scrollToElementWhenReady(id)
    }
  }, [location.pathname, location.hash, location.key, title, ready, keepScroll])
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (menuOpen) {
      dialog.showModal()
      const oldOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        dialog.close()
        document.body.style.overflow = oldOverflow
      }
    }
    dialog.close()
  }, [menuOpen])
  async function signOut() {
    setLoggingOut(true)
    setLogoutError(null)
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (cause) {
      setLogoutError(cause)
    } finally {
      setLoggingOut(false)
    }
  }
  function closeMenu() {
    setMenuOpen(false)
    menuButton.current?.focus()
  }
  return (
    <div
      className={
        'bank-site modern' + (reporting ? ' reports' : '') + (dark && reporting ? ' night' : '')
      }
    >
      <a className="skip-link" href="#main">
        본문 바로가기
      </a>
      <header className="bank-header">
        <div className="bank-gnb content-width">
          <BrandLogo />
          <nav aria-label="주 메뉴" className="bank-main-nav">
            <NavLink to="/" end>
              <AppIcon name="home" />홈
            </NavLink>
            <NavLink to="/spending">
              <AppIcon name="chart" />
              소비 분석
            </NavLink>
            <Link
              to="/products"
              className={inProducts ? 'active' : undefined}
              aria-current={inProducts ? 'page' : undefined}
            >
              <AppIcon name="layers" />
              상품
            </Link>
            <NavLink to="/save">
              <AppIcon name="target" />
              저축 추천
            </NavLink>
            <NavLink to="/tools">
              <AppIcon name="calculator" />
              계산기
            </NavLink>
          </nav>
          <div className="user-tools">
            {reporting && (
              <button
                aria-label={dark ? '라이트 모드' : '다크 모드'}
                onClick={() => setDark(!dark)}
              >
                <AppIcon name={dark ? 'sun' : 'moon'} size={21} />
              </button>
            )}
            <Link to={user ? '/account' : loginPath(location)}>{user ? '내 정보' : '로그인'}</Link>
            <button
              className="all-menu-button"
              ref={menuButton}
              aria-label="전체메뉴"
              aria-expanded={menuOpen}
              aria-controls="all-menu"
              onClick={() => setMenuOpen(true)}
            >
              <AppIcon name="menu" size={25} />
            </button>
          </div>
        </div>
      </header>
      <dialog
        id="all-menu"
        ref={dialogRef}
        className="all-menu-dialog"
        aria-labelledby="all-menu-title"
        onCancel={() => setMenuOpen(false)}
        onClose={() => setMenuOpen(false)}
      >
        <div className="all-menu-heading">
          <h2 id="all-menu-title">전체메뉴</h2>
          <button onClick={closeMenu} aria-label="전체메뉴 닫기">
            <AppIcon name="close" size={25} />
          </button>
        </div>
        <div
          className="all-menu-grid"
          onClick={(event) => {
            if ((event.target as Element).closest('a')) closeMenu()
          }}
        >
          <section>
            <h3>상품</h3>
            <Link to="/products">상품 홈</Link>
            <Link to="/products/deposits">예금</Link>
            <Link to="/products/savings">적금</Link>
            <Link to="/products/housing">주택청약</Link>
            <Link to="/products/youth">청년 상품</Link>
            <Link to="/products/loans">대출</Link>
            <Link to="/cards">카드 추천</Link>
          </section>
          <section>
            <h3>내 계좌와 소비</h3>
            <Link to="/">홈</Link>
            {!staff && <Link to="/my">내 계좌</Link>}
            <Link to="/spending">소비 분석</Link>
          </section>
          <section>
            <h3>저축</h3>
            <Link to="/save">저축 추천</Link>
            <Link to="/strategy">나의 전략 세우기</Link>
            <Link to="/simulation">예·적금 모의 운용 (고객 로그인)</Link>
          </section>
          <section>
            <h3>계산기</h3>
            <Link to="/tools">계산기 안내·금리표</Link>
            {calculatorKinds.map((kind) => (
              <Link key={kind} to={`/tools/${kind}`}>
                {calculatorInfo[kind].title}
              </Link>
            ))}
            <Link to="/bank-lab">은행 경영 시뮬레이터</Link>
          </section>
          <section>
            <h3>금융 학습</h3>
            <Link to="/academy">학습 홈</Link>
            <Link to="/learn">은행업 개념 학습</Link>
            <Link to="/glossary">은행 용어 사전</Link>
          </section>
          <section>
            <h3>은행 업무 체험</h3>
            <Link to="/products/loans">대출상품 조회·신청</Link>
            <Link to={staff ? '/staff' : '/my#loans'}>
              {staff ? '직원 업무 범위' : '대출 신청 내역'}
            </Link>
            {staff && <Link to="/staff/reviews">대출 심사</Link>}
            {staff && <Link to="/staff/loans">대출 계정 조회</Link>}
            {admin && (
              <>
                <Link to="/admin/products">상품 관리</Link>
                <Link to="/admin/products/new">상품 등록</Link>
                <Link to="/admin/audit">감사 로그 조회</Link>
              </>
            )}
            <Link to="/guide#application">대출 신청 절차</Link>
          </section>
          <section>
            <h3>이용안내</h3>
            <Link to="/about">서비스 소개</Link>
            <Link to="/guide#service">서비스 구성</Link>
            <Link to="/guide#notice">시뮬레이션 안내</Link>
            <Link to="/guide#scope">서비스 제공 범위</Link>
            <Link to="/notice">서비스 고지</Link>
            <Link to="/terms">이용약관</Link>
            <Link to="/privacy">개인정보 처리방침</Link>
          </section>
          <section>
            <h3>내 계정</h3>
            {user ? (
              <>
                <Link to="/account">
                  {user.name}님 · {role}
                </Link>
                <button
                  className="signout"
                  disabled={loggingOut}
                  onClick={() => {
                    closeMenu()
                    void signOut()
                  }}
                >
                  로그아웃
                </button>
              </>
            ) : (
              <Link to={loginPath(location)}>로그인</Link>
            )}
            {!user && <Link to="/login?mode=register">회원가입</Link>}
            {user && <Link to="/account">{staff ? '내 정보' : '내 정보·비밀번호 변경'}</Link>}
          </section>
        </div>
      </dialog>
      <main
        id="main"
        className={`bank-main content-width ${location.pathname === '/' ? 'home-main' : ''}`}
        tabIndex={-1}
      >
        {!reporting && (
          <nav className="bank-breadcrumb" aria-label="현재 위치">
            <Link to="/" aria-label="홈">
              <AppIcon name="home" size={14} />
            </Link>
            <AppIcon name="chevron" size={12} />
            <span aria-current="page">{title}</span>
          </nav>
        )}
        <ErrorNotice error={logoutError} />
        {!ready || loggingOut ? (
          <div className="empty-state" role="status">
            {loggingOut ? '로그아웃 중입니다.' : '이용 정보를 확인하고 있습니다.'}
          </div>
        ) : (
          <RouteErrorBoundary resetKey={location.pathname + location.search}>
            <Suspense
              fallback={
                <div className="empty-state route-loading" role="status">
                  화면을 불러오고 있습니다.
                </div>
              }
            >
              <Routes location={shown}>
                <Route path="/" element={<Report key="home" view="home" model={report} />} />
                <Route
                  path="/spending"
                  element={<Report key="spending" view="spending" model={report} />}
                />
                <Route path="/cards" element={<Report key="cards" view="cards" model={report} />} />
                <Route path="/academy" element={<Academy />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/guide" element={<GuidePage />} />
                <Route path="/terms" element={<LegalDocumentPage code="TERMS" />} />
                <Route path="/privacy" element={<LegalDocumentPage code="PRIVACY" />} />
                <Route path="/notice" element={<LegalDocumentPage code="NOTICE" />} />
                <Route path="/learn" element={<LearnPage />} />
                <Route path="/learn/:slug" element={<ConceptPage key={location.pathname} />} />
                <Route path="/glossary" element={<GlossaryPage />} />
                <Route path="/tools" element={<ToolsPage />} />
                <Route path="/tools/:kind" element={<CalculatorPage key={location.pathname} />} />
                <Route path="/strategy" element={<StrategyPage />} />
                <Route path="/bank-lab" element={<BankLabPage />} />
                <Route
                  path="/strategy/saves"
                  element={
                    <Protected>
                      <StrategySavesPage />
                    </Protected>
                  }
                />
                <Route
                  path="/strategy/saves/compare"
                  element={
                    <Protected>
                      <StrategyComparePage />
                    </Protected>
                  }
                />
                <Route
                  path="/strategy/saves/:id"
                  element={
                    <Protected>
                      <StrategySavePage key={location.pathname} />
                    </Protected>
                  }
                />
                <Route
                  path="/simulation"
                  element={
                    <Protected>
                      <SimulationPage />
                    </Protected>
                  }
                />
                <Route
                  path="/simulation/accounts/:id"
                  element={
                    <Protected>
                      <SimulationAccountPage key={location.pathname} />
                    </Protected>
                  }
                />
                <Route
                  path="/simulation/history"
                  element={
                    <Protected>
                      <SimulationHistoryPage />
                    </Protected>
                  }
                />
                <Route
                  path="/simulation/history/:id"
                  element={
                    <Protected>
                      <SimulationReportPage key={location.pathname} />
                    </Protected>
                  }
                />
                <Route
                  path="/login"
                  element={
                    user ? (
                      <Navigate
                        to={destinationAfterAuthentication(
                          new URLSearchParams(location.search).get('redirect'),
                          user.role,
                          new URLSearchParams(location.search).get('mode') === 'register',
                        )}
                        replace
                      />
                    ) : (
                      <AuthPage />
                    )
                  }
                />
                <Route
                  path="/my"
                  element={
                    <Protected>
                      <DashboardPage report={report} />
                    </Protected>
                  }
                />
                <Route path="/save" element={<SavePage flow={flow} memory={memory} />} />
                <Route path="/products" element={<ProductHubPage />} />
                <Route
                  path="/products/deposits"
                  element={<SavingsListPage key="deposits" kind="deposits" />}
                />
                <Route
                  path="/products/savings"
                  element={<SavingsListPage key="savings" kind="savings" />}
                />
                <Route
                  path="/products/deposits/:code"
                  element={<SavingsProductPage key={location.pathname} kind="deposits" />}
                />
                <Route
                  path="/products/savings/:code"
                  element={<SavingsProductPage key={location.pathname} kind="savings" />}
                />
                <Route path="/products/housing" element={<HousingPage />} />
                <Route path="/products/youth" element={<YouthPage />} />
                <Route path="/products/loans" element={<ProductsPage />} />
                <Route path="/products/:id" element={<ProductPage key={location.pathname} />} />
                <Route
                  path="/applications/:id"
                  element={
                    <Protected>
                      <ApplicationPage key={location.pathname} />
                    </Protected>
                  }
                />
                <Route
                  path="/loans/:id"
                  element={
                    <Protected>
                      <LoanPage key={location.pathname} />
                    </Protected>
                  }
                />
                <Route
                  path="/staff"
                  element={
                    <Protected staff>
                      <StaffPage />
                    </Protected>
                  }
                />
                <Route
                  path="/account"
                  element={
                    <Protected anyRole>
                      <AccountPage />
                    </Protected>
                  }
                />
                <Route
                  path="/staff/dashboard"
                  element={
                    <Protected staff>
                      <OpsDashboardPage />
                    </Protected>
                  }
                />
                <Route
                  path="/staff/reviews"
                  element={
                    <Protected staff>
                      <StaffReviewsPage />
                    </Protected>
                  }
                />
                <Route
                  path="/staff/reviews/:id"
                  element={
                    <Protected staff>
                      <StaffReviewPage key={location.pathname} />
                    </Protected>
                  }
                />
                <Route
                  path="/staff/loans"
                  element={
                    <Protected staff>
                      <StaffLoansPage />
                    </Protected>
                  }
                />
                <Route
                  path="/staff/loans/:id"
                  element={
                    <Protected staff>
                      <StaffLoanPage key={location.pathname} />
                    </Protected>
                  }
                />
                <Route path="/admin" element={<Navigate to="/admin/products" replace />} />
                <Route path="/admin/products" element={adminRoute(<AdminProductsPage />)} />
                <Route path="/admin/audit" element={adminRoute(<AdminAuditLogsPage />)} />
                <Route path="/admin/products/new" element={adminRoute(<AdminProductNewPage />)} />
                <Route
                  path="/admin/products/:id"
                  element={adminRoute(<AdminProductPage key={location.pathname} />)}
                />
                <Route
                  path="/admin/products/:id/policies/new"
                  element={adminRoute(<AdminPolicyPublishPage key={location.pathname} />)}
                />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </RouteErrorBoundary>
        )}
      </main>
      <footer className="bank-footer">
        <div className="content-width">
          <nav className="footer-links" aria-label="하단 메뉴">
            <Link to="/about">서비스 소개</Link>
            <Link to="/guide#notice">시뮬레이션 안내</Link>
            <Link to="/academy">금융 학습</Link>
            <Link to="/glossary">용어 사전</Link>
            <Link to="/tools">계산기</Link>
            <Link to="/strategy">나의 전략</Link>
            <Link to="/simulation">모의 운용</Link>
            <Link to="/products/loans">대출 업무 체험</Link>
            <Link to={staff ? '/staff' : '/my'}>{staff ? '직원업무' : '내 계좌'}</Link>
          </nav>
          <nav className="footer-links footer-legal" aria-label="약관 및 정책">
            <Link to="/terms">이용약관</Link>
            <Link to="/privacy">
              <strong>개인정보 처리방침</strong>
            </Link>
            <Link to="/notice">서비스 고지</Link>
          </nav>
          <div className="footer-bottom">
            <div>
              <span className="footer-brand-row">
                <BrandMark size={20} />
                <strong>{brand.name}</strong>
              </span>
              <p>{brand.description}</p>
              <small>
                © {new Date().getFullYear()} {brand.name}. All rights reserved.
              </small>
            </div>
            <p className="footer-disclaimer">
              {brand.notice}
              <br />
              카드 추천과 저축 추천에서 추천하는 상품은 모두 가상입니다.
              <br />
              계산·전략 결과는 공개된 교육용 규칙의 결과입니다.
              <br />
              회원가입과 신청에는 실제 개인정보와 금융정보를 입력하지 마세요.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
