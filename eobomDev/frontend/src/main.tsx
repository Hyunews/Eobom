// 10-9 — 새 디자인(redesign)이 뿌리 앱이다. 옛 라우터(App.tsx)·`/preview` 분기·미리보기 로그인 복귀 장치는 걷었다(00-44 §9-5-3).
import React from 'react'
import ReactDOM from 'react-dom/client'
import { RootApp } from './redesign/RootApp'
import { RdErrorBoundary } from './redesign/RdErrorBoundary'
import './redesign/redesign.css'
import './redesign/parts/parts.css'
import './redesign/pages/landing.css'

// 소셜 로그인은 각 회사를 다녀오는 전체 페이지 이동이고, 서버는 항상 '/'로 돌려보낸다(`/#loginSuccess…` · `/#socialLinkPrompt…` · `/?loginError=…`).
// 시작할 때 저장해 둔 돌아올 경로(초대 링크 포함)가 있으면 앱이 뜨기 전에 주소만 그 쪽으로 바꿔 둔다 — AuthProvider가 그 주소에서 결과를 처리한다.
// 🔄 10-9: 옛 App.tsx가 하던 일(2026-09-10 사람 리포트)을 이어받는다. 키 값은 lib/storage.ts PENDING_RETURN_PATH_KEY 와 같다.
const RETURN_PATH_KEY = 'eobom_pending_return_path'
const { pathname, search, hash } = window.location
if (pathname === '/' && (hash.includes('loginSuccess') || hash.includes('socialLinkPrompt') || search.includes('loginError='))) {
  let back: string | null = null
  try {
    back = sessionStorage.getItem(RETURN_PATH_KEY)
  } catch {
    back = null
  }
  if (back && back !== '/' && back.startsWith('/') && !back.startsWith('//')) window.history.replaceState(null, '', back + search + hash)
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RdErrorBoundary>
      <RootApp />
    </RdErrorBoundary>
  </React.StrictMode>,
)
