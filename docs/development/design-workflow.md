# 화면 변경과 리뷰

## 팀원 첫 설정
저장소 루트에서 Codex를 열고 프로젝트를 신뢰한 뒤 새 세션의 `/skills`에서 스킬을 확인한다. 로컬 설치본과 참조 파일은 `.agents/skills/`에 있으며 커밋과 원본 경로는 `.agents/design-skills.lock.json`에 기록한다. 팀원별 추가 설치 없이 같은 지침을 읽는다.

첫 호출 예시: `$frontend-design DESIGN.md와 세계 탭의 승인 전·후·완료 캡처를 읽고 다음 동작이 모호한 곳 세 가지를 짚어줘.`

## 작업별 순서
| 시점 | 호출 | 확인할 결과 |
|---|---|---|
| 기준 설정 | `$create-design-md` · `$impeccable init` | 기존 토큰·캡처에서 DESIGN.md와 PRODUCT.md를 확인 |
| 구도 | `$frontend-design` · `$impeccable critique` | 첫 화면에서 지형과 오늘의 버튼이 함께 보이는 상태별 배치 |
| 컴포넌트 | `$baseline-ui` · `$impeccable layout` | 겹치는 동작 통합, 길어진 한글 줄바꿈 |
| 장면 전환 | `$emil-design-eng` · `$animate-expo` · `$review-animations` | 출항·착륙 중 건너뛰기 및 모션 감소 반응 |
| 검사 | `$fixing-motion-performance` · `$fixing-accessibility` · `$web-design-guidelines` | 유휴 렌더링, 터치 영역, 웹 포커스, 동기화 상태 |

설계가 충돌하면 사용자가 승인한 제품 행동과 DESIGN.md를 우선한다. 대안 비교가 필요할 때만 [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)와 [Taste](https://github.com/Leonxlnx/taste-skill)의 `design-taste-frontend`를 사용한다.

## 레퍼런스와 검사 도구
- Figma는 기존 연결에서 팀 프레임의 링크·스크린샷·컴포넌트 간격을 읽는다. 새 환경은 `codex mcp add figma --url https://mcp.figma.com/mcp` 후 `codex mcp login figma`로 연결한다.
- Mobbin은 프로젝트 설정을 읽은 뒤 `codex mcp login mobbin`으로 개인 계정을 인증한다. 습관 앱의 계획·완료·기록 흐름에서 채택한 패턴과 출처를 PR에 남긴다. 접근이 어려울 때는 팀이 공유한 디자인 원본과 현재 앱 캡처를 사용한다.
- Playwright MCP는 격리된 브라우저로 로컬 Expo Web을 탐색한다. CLI 회귀 검사는 `mobile/`의 `npm run test:gui` · `npm run test:e2e`로 재현한다. Chromium이 없는 개발 환경에서는 Playwright 브라우저를 먼저 설치한다.
- 필요 시 UI Skills MCP에서 지침을 조회하고 shadcn·21st.dev에서 목록/선택 패턴을, tweakcn에서 색 조합을 비교한다. 팀 앱 구현은 Expo 공통 컴포넌트와 TypeScript 토큰을 사용한다.

## PR에 기록할 내용
사용한 스킬, 발견한 문제, 실제 수정, 동일 데이터·너비의 변경 전후 캡처, 테스트 결과를 적는다. 화면 비교에는 합성 계정과 정지 장면을 사용한다. 모바일 너비 360·390·430, 확대 글꼴, 키보드·포커스 복귀, 지원 상태와 기록 재전송을 확인한다.
