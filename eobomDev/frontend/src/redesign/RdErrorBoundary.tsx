import React from 'react';
import { RdButton } from './parts/RdButtons';
import { RdState } from './parts/RdState';

// 00-42 §5.2 ③ — 앱 최상단 오류 경계. 화면 코드가 렌더 중 깨지면 빈 화면 대신 안내를 보여 준다.
// 🔄 10-9: 옛 components/ErrorBoundary.tsx의 문구·동작을 그대로 두고 새 부품(RdState·RdButton)으로 옮겼다.
// 🔴 오류는 서버 에러 기록으로 보내지 않는다(프론트 에러 수집은 00-42 L-3 후순위) — 콘솔에만 남는다.
// 라우터 바깥(main.tsx)에 걸리므로 useNavigate를 쓰지 않고 location을 쓴다. 문구는 사실만(00-39).

export class RdErrorBoundary extends React.Component<React.PropsWithChildren, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('화면 오류:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="rd-root" role="alert">
        <RdState kind="error" title="일시적인 오류가 발생했습니다." desc="새로고침해도 같은 화면이 나오면 홈으로 이동해 주세요.">
          <RdButton kind="secondary" onClick={() => window.location.assign('/')}>홈으로</RdButton>
          <RdButton onClick={() => window.location.reload()}>새로고침</RdButton>
        </RdState>
      </div>
    );
  }
}
