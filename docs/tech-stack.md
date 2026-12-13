# 행동활성화 기반 목표 및 습관 에이전틱 앱 기술 스택 (`Activator`)

사용자는 중요한 삶의 영역과 가치를 고르고, 그 가치를 실천할 작은 행동 하나를 일상 계기(`cue`) 또는 오늘 일정에 연결한다. 승인과 완료를 입력하면 서버가 기록과 시대 성장 보상을 확정한다. **무엇을 얼마나 작게 시작할지**는 **Action Shaping Agent**가 구체화하고, **언제 시간이 비는지**는 결정론적 Python `allocate()`가 검증하며, **실천을 가로막은 장벽 탐색과 회고**는 **Barrier & Reflection Agent**가 담당한다.

## 1. 계층별 기술 선택

| 계층 | 선택 기술 | 담당 기능과 선정 이유 | 적용 상태 |
| --- | --- | --- | --- |
| 웹 클라이언트 (`web/`) | TypeScript 6, TanStack Start, React 19, Tailwind CSS 4, Three.js / React Three Fiber | PHQ-9 없이 가벼운 가치 온보딩, 단일 확정 제안 카드, 최대 3턴 대화형 미실천 회고, 석기부터 세상의 끝까지 13개 시대 3D 월드와 미션 동료 NPC를 제공한다. `contract.test.ts`로 OpenAPI와 Zod 스키마를 상시 대조한다. | 사용 중 |
| 모바일 클라이언트 (`mobile/`) | TypeScript 6, React Native 0.88, Expo SDK 58, Expo Router | 프로필, 목표, 승인, 회고, 3D 광장 및 원시 지구 화면을 iOS, Android, 웹에서 공유하며 `openapi-typescript`로 `schema.d.ts`를 생성한다. | 사용 중 |
| 클라이언트 영속 큐 | 웹 메모리 상태 및 재전송 `requestId`, 모바일 SQLCipher / IndexedDB | 응답 유실이나 오프라인 재접속 시에도 동일 `request_id`로 멱등 재전송하고, 민감 자유 입력을 브라우저 영구 저장소에 남기지 않는다. | 사용 중 |
| API 및 데이터 검증 (`server/`) | Python 3.12, FastAPI (`Activator API`), Pydantic 2, Uvicorn | 도메인별(`session`, `planning`, `practice`, `workflow`, `world`, `support`, `companion`, `workspace`) 계층 분리와 엄격한 입출력 스키마 검증을 수행한다. | 사용 중 |
| 에이전트 오케스트레이션 | LangGraph 1.2.20, LangChain Core, `AsyncSqliteSaver` | 순수 **3코어 노드(`ActionShapingNode`, `ProposalConfirmNode`, `ReflectionNode`) / 8엣지**와 2대 임상 에이전트 서브그래프로 구성된다. 사용자 결정은 `interrupt()`와 `Command(resume=...)`로 복원한다. | 사용 중 |
| 일정 및 최소 행동 검증 | Python `allocate()`, MVA 규칙 검증기, SQLite | 별도 일정 LLM 없이 선행 과업 위상 정렬, 비충돌 슬롯 배정, 최소 시작 행동(`is_mva`: 5분 이하, 마찰도 2 이하) 검증을 결정론적 코드로 처리한다. | 사용 중 |
| 보상 및 시대 진화 | `earth.py`, `plaza.py`, `secrets.choice`, SQLite 트랜잭션 | 고유 실천 횟수(`2n+1`회)에 따라 3D 시대가 발전하며 쉬어가도 절대 퇴행하지 않는 비처벌적 성장을 보장한다. | 사용 중 |
| 개발 및 자동 검증 (CI) | Node.js 24, uv, Ruff, pytest(148건), Vitest(115건), Playwright E2E | 백엔드 아키텍처 의존성 규칙, OpenAPI 및 Graph API 다이어그램 일치 여부, 웹 및 모바일 E2E 시나리오를 GitHub Actions에서 상시 검증한다. | 사용 중 |

시연 및 로컬 서버는 단일 프로세스에서 3중 SQLite(`app.db`: 세션과 지원 상태, `goals.db`: 습관과 계획, 완료, 회고, 세계 상태, `goal-checkpoints.db`: LangGraph 재개 지점)를 사용한다.

## 2. 프로필과 행동 구체화 입력

| 입력 요소 | 제품에서 사용하는 내용 | 현재 구현 방식 |
| --- | --- | --- |
| 호칭 (선택) | 사용자에게 부를 이름 또는 별명 (최대 12자) | 비워 두고 건너뛰어도 곧바로 영역 선택으로 넘어간다. |
| 삶의 영역과 가치 | 5대 삶의 영역(`RELATIONSHIPS`, `EDUCATION_CAREER`, `RECREATION`, `MIND_BODY_SPIRIT`, `DAILY_RESPONSIBILITIES`)과 가치 문장 | BATD-R 원리에 따라 영역별 예시 선택 또는 직접 수정을 지원하며, 행동을 먼저 적은 경우 첫 행동 후보(`action_candidate`)로 보존한다. |
| 실행 선호 | 영역별 시작하기 편한 방식 (예: 짧은 글로 전하기, 눈에 보이는 한 곳부터) | `Action Shaping Agent`가 같은 가치에서도 사용자의 선호 방식에 맞는 첫 행동을 제안한다. |
| 실천 계기(`cue`) | `아침에 일어나서`, `점심을 먹고 나서`, `집에 돌아와서`, `잠들기 전`, `편한 때`, 또는 `직접 쓰기` | 온보딩에서 미리 묻지 않고, 실제로 행동이 제안되는 `ProposalStage`의 `"언제 해볼까요?"`에서 행동을 보며 한 번만 선택해 즉시 확정한다. |

[워크플로우 요청 스키마](../server/app/domains/workflow/schemas.py) / [웹 제안 및 회고 화면](../web/src/features/quest/plan-stages.tsx)

## 3. 제안, 단일 확정, 대화형 장벽 회고 흐름

| 사용자 상황 | 제안과 승인 흐름 | 처리 노드 및 에이전트 |
| --- | --- | --- |
| 첫 행동 또는 새 습관 설정 | 기운(`regular` / `low`, 저에너지 시 5분 이하 상한)에 맞춰 첫 행동과 계기(`cue`)를 한 카드에서 편집하고 `[이 계획으로 정하기]` 한 번으로 즉시 확정한다. | `ActionShapingNode` (`Action Shaping Agent`) → `ProposalConfirmNode` (`preconfirmed` 중복 확인 생략 및 계획 일괄 저장) |
| 다단계 과업 계획 및 세분화 | 예정된 과업(`PLAN`)이나 세분화 요청(`detail`, `shrink_step`, `minimum`)을 최소 시작 행동(`is_mva`)이 포함된 단계로 나누고 비충돌 시간대에 배치한다. | `ActionShapingNode` (`ActionShapingLLM → AllocateAndValidateMVA`) → `ProposalConfirmNode` |
| 실천 완료 또는 미실천 날의 회고 | 완료 후에는 그대로 반복, 축소, 다른 행동, 휴식을 고른다. 못 한 날(`outcome="missed"`)에는 최대 3턴 대화로 무엇이 걸렸는지 듣고 맞춤 조정을 추천하며, 축소 위임(`auto_shrink`) 시에만 `ActionShapingNode`로 핸드오프한다. | `ReflectionNode` (`Barrier & Reflection Agent` + `@tool get_habit_history`) |

[통합 메인 그래프](../server/app/domains/workflow/engine/main_graph.py) / [과업 배치 및 우선순위 코드](../server/app/domains/workflow/engine/allocation.py)

## 4. 단계 보상과 비처벌적 세계 진화

| 항목 | 현재 동작 | 화면 반영 |
| --- | --- | --- |
| 단계별 포인트 및 수집품 | 과업 기본 80점을 단계 순번에 비례 배분하고 최종 완료 시 20점 보너스(합계 100점)와 `secrets.choice` 기반 3종 수집품 중 1종을 멱등 저장한다. | 같은 완료 요청이 재전송되어도 중복 점수나 재추첨이 발생하지 않는다. |
| 13개 시대 여정 (`earth.py`) | 고유 실천 목표(`2n+1`회: 석기 3회, 농경 5회, 중세 7회, 현대 9회 ... 세상의 끝까지 총 13개 시대)를 달성하면 사용자가 원할 때 다음 시대로 출발한다. | 실천마다 마을 건축물과 미션 동료 NPC가 늘어나며, 쉬는 날에도 세계는 절대 퇴행하지 않는다. |
