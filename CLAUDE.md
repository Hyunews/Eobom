# CLAUDE.md — 이어봄 (루트)

> 🔴 **CLI가 자동 로드하는 파일은 이것 하나뿐**, 규칙 본문은 `.harness/`에 있다.
> 부팅 3개는 **SessionStart 훅이 주입**(08-28) — 보이면 다시 열지 말고, **안 보이면 직접 읽는다.**

## 🔴 소유권 — 포인터로 두지 않고 여기 적는다

| 모드 | 쓰는 곳 | 🔴 쓰지 않는 곳 |
|---|---|---|
| `[Claude:Opus]` 기획·설계 | `docs/` · `.harness/` | **`eobomDev/`** |
| `[Claude:Sonnet]` 개발·구현 | `eobomDev/` | **`docs/`** |

- **Opus는 코드를 짜지 않는다.** 스펙이 서면 핸드오프 블록을 출력하고 **멈춘다.**
  🔴 *"충돌 없으니 이 정도는"* 도 안 된다(08-25 실제 위반·전량 revert). **미끄러져도 경고가 안 뜬다.**
- **권한이 같아 막아주는 장치가 없다** — 스스로 지킨다. **모드 전환도 핸드오프**(`/model sonnet` 안내).
- 사람이 *"맡아서 진행해줘"* 라고 해도 **구현이면 핸드오프가 곧 진행**이다.

## 부팅 — 훅이 주입한다, 안 오면 직접 읽는다 (`.harness/AGENTS.md` §0)

1. `.harness/memory/context.md` — 지금 상태 + "다음 할 일"
2. `.harness/memory/pending-approvals.md` — 🔴 **여기 있는 건 착수 금지**
3. `.harness/AGENTS.md` — 행동 규칙 SSOT + 조건부 로드 표(§0-1)

## 그 외

- 🔄 **커밋은 에이전트가 직접 한다**(11-24 개발자 지시 — 08-27 "사람이 한다"를 바꿈). 작업 단위가 끝나면
  묻지 않고 `git commit`(푸시·`main` 병합은 계속 사람). 자기 소유 파일만 담고, 남의 미커밋 변경은 건드리지 않는다.
  브랜치는 **main 직접**. 예외(10-21): **디자인 개편 8단계 묶음 1~14는 `redesign` 브랜치에 쌓는다** — main 병합은 10단계 교체 때 사람(`00-44` §9-4). 예외(10-08): **클라우드 세션은 자기 작업 브랜치(`docs/domain-XX`)에만** 커밋·푸시한다 — main 병합은 사람(squash).
- **한국어로만** 답한다.
- `reports/`는 읽기 전용 — 고칠 게 보이면 `context.md`에 `[Gemini]` 요청으로 남긴다.
- 🔴 **DB에 쓰기 전 백업** — `powershell -File .harness/tools/backup-db.ps1 -Target local|prod`
  (**`-Target` 필수**·기본값 없음, 09-30 — 없으면 실패. 로컬=Docker `eobom-postgres`, 운영=Supabase. `db-safety.md` 표).
  🔴 **지금 쓸 DB와 같은 `-Target`을 골랐는지** 확인할 것(09-30 안내 사고 = 로컬 작업 중 운영을 뜸).
  파일명 `local-`/`prod-`로 대상을 확인하고 **파일이 생겼는지까지**가 통과.
  🔴 **스키마 변경만이 아니다**: `deleteMany`·`updateMany`·`migrate`·`db push`·**정리 스크립트**·시드.
  **로컬도 예외 아님**(08-05·08-27 2회 유실). 절차 → `.harness/db-safety.md`.
- "완료" 선언 전 `.harness/done.md` 체크리스트를 통과할 것.
