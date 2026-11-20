# 새 목표·일정 관리 설계 기준 파일 검수

기존 저장소에서는 실행 기반을 보존하고, 단일 활동·펫 성장 중심의 도메인을 교체하는 것이 적절하다.
현재 코드 전체를 삭제하기보다, 재사용할 공통 기능과 대체할 제품 기능을 분리한다.

- 검수일: 2026-11-20
- 저장소: `/Users/idohyeon/Desktop/과제/Interactive Intelligent System/dev/Behavioral_Activation_AGENT`
- 브랜치: `main`
- 기준 커밋: `98ffb3969af405f40f8055309b405fedc97fc3fe`
- 대상: 기준 커밋의 추적 파일 **109개 전체**. `feat/frontend-mvp` 및 과거 로컬 사본은 합산하지 않았다.
- 결과물: 이 문서와 [파일별 검수 목록 CSV](20261120-file-retention-inventory.csv)
- 작업 범위: 분류·근거·이행 조건 작성. 기존 파일의 삭제·이동·수정 및 커밋·푸시는 수행하지 않았다.

## 1. 판정 요약

| 구분 | 파일 수 | 적용 방식 |
|---|---:|---|
| 보존 | 46 | 공통 UI·저장·오류·환경·라이선스·마이그레이션 기반 유지 |
| 수정 활용 | 52 | 유용한 기반을 유지하면서 새 목표·과업·단계·일정 계약 적용 |
| 이력 보존·아카이브 후보 | 5 | 과거 설계·UI 증빙을 현재 설계와 분리해 보존 |
| 미참조 삭제 후보 | 1 | 추적된 코드·설정에서 참조를 찾지 못한 자산 |
| 대체 후 삭제 후보 | 5 | 참조하는 화면·라우트·검사까지 대체한 뒤 제거 여부 확정 |
| 합계 | 109 | 각 파일을 한 분류에만 배정 |

**보존은 기존 제품 화면과 기능을 그대로 채택한다는 뜻이 아니다.**
예를 들어 저장 큐는 유지하되, 완료 대상은 단일 활동에서 선택한 과업 단계로 바꾼다.
아이콘은 현재 설정이 참조하므로 유지하며, 새 테마가 마련되면 함께 교체한다.
아카이브 후보는 삭제 대상과 구분한다.

## 2. 비교 기준

새 설계의 중심은 사용자의 목표를 과업·단계·일정으로 구체화하는 과정이다.

| 새 설계 영역 | 이번 검수에 적용한 기준 |
|---|---|
| Profile | 카테고리·가치·성향·루틴과 월/주/일 목표를 표현할 수 있어야 한다. |
| 계획 | 기존 과업이 있으면 단계와 일정을 만들고, 없으면 토픽 선택을 거친다. |
| 우선순위 | general/rush, 중요도·마감·선행 과업·가용 시간·기존 일정이 계획에 반영된다. |
| 승인 | 사용자가 검토한 초안과 버전을 승인하고, 일정 변화 시 다시 확인한다. |
| 완료·보상 | 승인된 단계에 완료를 연결하고 과업의 발생 회차를 구분해 중복 보상을 제어한다. |
| 역할 | Director·Analysis의 병렬 준비 후 Act-Planner가 계획을 생성한다. Counselor는 질문·조건 확인을 돕는다. |
| 실행 제어 | 코드가 라우팅·검증·저장·보상을 제어하며, 질문·승인 대기를 복원한다. |
| 클리커 | 선택형 입력 장치로 연결하며, 입력이 어느 승인된 단계를 가리키는지 명확히 한다. |
| 게임 | 땅파기와 Universe는 비교할 테마 후보이다. 기존 고양이나 새 우주 테마를 확정으로 간주하지 않는다. |

비교에 사용한 자료는 다음과 같다.

- [새 설계 분기안](</Users/idohyeon/Desktop/강의자료/2-2/IISD/output/20261119_goal_scheduler/목표_일정관리_LangGraph_설계분기안.md>)
- [노드·에이전트·시스템 설명](</Users/idohyeon/Desktop/강의자료/2-2/IISD/output/20261119_goal_scheduler/워크플로우_구성_및_노드_설명.md>)
- [별도 프로토타입 코드](</Users/idohyeon/Desktop/강의자료/2-2/IISD/output/20261119_goal_scheduler/code>)
- [별도 프로토타입 검증 기록](</Users/idohyeon/Desktop/강의자료/2-2/IISD/output/20261119_goal_scheduler/검증_결과.md>)

새 프로토타입은 저장소 밖의 Python 패키지이다.
현재 main에는 이전 LangGraph 런타임이 제거되어 있고, 공통 FastAPI 서버와 기존 프론트엔드가 남아 있다.
따라서 현재 저장소의 계획 기능을 새 그래프가 이미 수행하는 것으로 해석하지 않는다.
새 프로토타입의 세부 보상값·테마·정렬 기본값은 통합 시 제품 규칙으로 확인할 항목이다.

## 3. 먼저 수정할 구조

### 3.1 단일 활동 계약을 목표·과업·단계 계약으로 전환

여러 일정과 단계별 진행을 다루려면 API와 저장 모델을 함께 바꿔야 한다.

- `server/app/models.py`의 Profile은 단일 목표와 현재 여건 중심이다.
- PlanView는 하나의 주 활동과 최대 두 대안을 표현한다.
- EventRequest는 계획 ID·버전은 받지만 과업·단계·회차를 받지 않는다.
- `mobile/src/state/SessionProvider.tsx`도 `active_plan` 또는 `plan` 하나를 선택한다.
- 새 계약에는 목표 계층, 과업, 단계, 배치 일정, 선택한 완료 대상이 필요하다.

**판정:** models·서비스·Provider·생성 타입을 수정 활용한다.
API 모델부터 확정한 뒤 OpenAPI와 TypeScript 타입을 함께 생성한다.

### 3.2 계획 확정 범위를 선택한 계획으로 좁힘

현재 계획 확정 코드는 다른 모든 확정 활동을 정지시키므로 여러 일정 관리와 충돌한다.

- `server/app/store.py:289`의 `confirm()`은 이전 승인 구간을 닫는다.
- 같은 사용자에게 있는 모든 CONFIRMED 계획을 PAUSED로 바꾼다.
- 예약된 알림도 사용자 범위로 취소한다.
- 새 구조에서는 수정한 계획·과업·단계 범위와 실제 시간 충돌을 기준으로 반영해야 한다.

**판정:** 인증·승인 이력·트랜잭션 기반은 보존하고, 단일 활성 계획 전제는 교체한다.

### 3.3 전체 활동 완료·성장을 단계 완료·보상으로 전환

클릭 한 번의 의미를 선택한 단계에 연결해야 새 보상 정책을 일관되게 적용할 수 있다.

- `server/app/service.py`의 완료 이벤트는 현재 계획 전체의 완료를 기록한다.
- 기존 DB는 활동 로그를 계획·버전 기준으로, 성장을 계획 기준으로 제한한다.
- 새 프로토타입은 단계 완료와 과업 발생 회차의 보상을 구분한다.
- 클리커·앱의 같은 입력은 동일한 단계에 한 번만 반영해야 한다.

**판정:** 이벤트 접수·중복 처리·출력 ACK는 재사용한다.
완료 식별자와 보상 원장을 새 마이그레이션으로 확장한다.

### 3.4 입력 시점과 그래프 대기·재개를 프론트에 연결

영속 큐가 있어도 완료 대상과 입력 시각이 요청 본문에 없으면 재연결 때 의미가 달라질 수 있다.

- `SessionProvider.tsx:91`의 이벤트 생성은 `event_id`, `kind`, `source`에서 시작한다.
- 완료 시 계획 ID·버전은 추가하지만 `occurred_at`은 설정하지 않는다.
- 큐의 `created_at`은 별도 메타데이터로, 이 요청의 `occurred_at`을 대신하지 않는다.
- 새 단계 완료 요청에는 입력 당시 단계·계획 버전·발생 회차·시각을 고정해 보관한다.
- 새 그래프의 토픽 선택·조건 보완·승인은 같은 실행의 대기 항목으로 화면에 표시한다.

**판정:** `sessionEngine.ts`의 선저장·재전송 구조를 보존한다.
단일 SessionView 성공 응답 전제를 새로운 대기·재개 계약과 연결한다.

### 3.5 지원 화면의 명시적 복귀 구현

지원 후 사용자가 다시 입력하는 흐름을 서버와 앱이 같은 의미로 처리해야 한다.

- 현재 main에는 지원 복귀 전용 라우트가 없다.
- `support.tsx`의 지원 종료 버튼은 예시 모드에만 있다.
- `sessionEngine.ts`는 `held ||= ...`로 보류 상태를 누적한다.
- 새 프로토타입의 `resume_support()`를 API에 연결하고 앱에도 명시적 전이를 마련한다.
- 복귀 선택 후 새 입력을 받으며, 보류된 과거 출력을 자동 실행하지 않도록 한다.

**판정:** 지원 화면·공통 지원 코드는 유지하고 복귀 계약을 보완한다.
PHQ-9 선택 기능의 유지 여부와 지원 기능 자체의 유지 여부는 분리한다.

### 3.6 현재 문서·검사 기준 정리

현재 구현과 다른 문서는 개발 판단의 기준에서 먼저 분리할 필요가 있다.

- `agentic-system-core-summary.md`는 제거된 8개 노드와 옛 `server/app/agent/`를 설명한다.
- 새 프로토타입은 업무 노드 14개이며, 이전 messages reducer·역할별 tool loop 설명과 구조가 다르다.
- `frontend.yml`에는 서버 변경 감지·서버 검사·실제 API 여정 검사가 없다.
- 공통 서버 테스트 일부는 계획 API의 `503 WORKFLOW_UNAVAILABLE`을 정상 결과로 검사한다.

**판정:** 이전 문서는 아카이브 후보로 분리한다.
새 런타임 연결 시 503 확인 검사를 실제 계획·재개 검사로 교체하고 CI에 포함한다.

## 4. 삭제 후보와 선행 조건

삭제 후보 6개 중 즉시 정리 대상으로 검토할 만한 것은 미참조 이미지 1개이다.
나머지 5개는 실행 경로에 연결되어 있어 대체 구현과 함께 정리해야 한다.

| 후보 | 현재 연결 | 삭제 전 필요한 작업 |
|---|---|---|
| `mobile/assets/splash-icon.png` | 추적 코드·설정 내 파일명 참조 0건 | 별도 플랫폼 설정에서 사용할 의도가 없는지 확인 |
| `mobile/src/assets/neuru.ts` | CatCompanion의 SVG 입력 | 새 자산으로 CatCompanion 호출부 교체 |
| `mobile/src/components/CatCompanion.tsx` | 홈·대화·온보딩·도감에서 사용 | 새 시각 요소 적용, 모션 감소·지원 반응 제어 보존 |
| `mobile/src/app/(tabs)/collection.tsx` | Router 도감 탭 및 펫 성장 표시 | 새 게임/탐색 화면 구성과 테스트 교체 |
| `mobile/src/app/assessment.tsx` | 설정 링크·루트 경로·평가 API | 평가 기능 범위 결정 후 관련 진입·계약·예시·검사 정리 |
| `server/app/guidance.py` | main의 서비스 생성 및 두 guidance 라우트 | 새 프로필·질문/재개 연결 후 라우트·계약 동시 교체 |

`preview.ts`는 삭제 후보로 분류하지 않았다.
예시 데이터 외에 Settings·Experience·기본값·가치 항목을 실제 화면도 사용한다.
공유 정의를 옮기고 예시 시나리오를 다시 만드는 방식이 적절하다.

### 파일 내부에서 교체할 이전 로직

| 위치 | 교체할 내용 | 유지할 내용 |
|---|---|---|
| `models.py`, `store.py` | 단일 목표·주 활동/대안·하나의 활성 계획 | 입력 검증·소유권·승인 이력 |
| `service.py` | 계획 전체 완료·성장 1회, 런타임 제거용 임시 응답 | 요청 재전송·중복 방지·지원·effects/ACK |
| `preview.ts` | 고양이 성장 시나리오·구형 계획 fixtures | 예시 모드와 API 모드의 분리 구조 |
| `onboarding.tsx`, `index.tsx` | 고양이 중심 초기 설정·단일 부탁 홈 | 선택형 입력·초안 저장·접근성 구성 |
| `journal.tsx`, `settings.tsx` | 새 범위에서 제외하기로 결정한 평가 전용 영역 | 회고·알림·모션·지원 설정 |
| `workflow.tsx`, 테스트들 | 구형 노드·활동·성장·모델 이름 단정 | 상태 추적·시나리오 실행·복원 검증 |

## 5. 반드시 보존할 기반

공통 서버와 프론트의 복원·일관성 처리는 새 설계에서도 그대로 필요한 기반이다.

- **서버:** 인증, 사용자 소유권, 요청 ID와 내용 검증, 중복 완료 방지, 승인 이력.
- **저장:** SQLite 연결, 짧은 트랜잭션, 기존 SQL 마이그레이션 001~004.
- **출력:** effects의 대상·유효 시간·상태 검사와 ACK 처리.
- **프론트:** 영속 큐, 동일 요청 재전송, 입력 초안 복원, 웹/네이티브 저장 인터페이스.
- **UI:** 버튼·선택창·입력·피드백·탐색·접근성과 반응형 기본 요소.
- **개발:** 잠금 파일, 환경 예시, 린트·형식·타입 검사, API 타입 생성 도구, 라이선스.

마이그레이션에 이전 기능의 테이블이 있다는 이유로 파일을 삭제하지 않는다.
새 스키마는 후속 마이그레이션으로 추가하고, 데이터 이동·폐기는 별도 절차로 다룬다.
이번 검수는 실행 DB의 사용자 데이터 삭제 여부를 판단하는 작업이 아니다.

## 6. 새 LangGraph 코드를 적용할 위치와 방식

새 프로토타입은 현재 저장소에 통합할 출발점으로 활용한다.
기존 공통 서버 파일과 같은 이름이라는 이유로 서로 덮어쓰지 않는다.

| 외부 프로토타입 | 적용 방향 | 기존 코드와의 연결 |
|---|---|---|
| `goal_workflow/graph.py` | 서버 안의 분리된 workflow 패키지로 도입 | 서비스에서 시작·재개를 호출하고 API 응답으로 변환 |
| `goal_workflow/models.py` | 목표·과업·단계·일정의 내부 모델 활용 | `app/models.py`의 전송 계약과 명시적으로 변환 |
| `goal_workflow/providers.py` | 역할별 생성 인터페이스·합성 제공자 활용 | 환경 설정·모델 호출·실행 검사 연결 |
| `goal_workflow/store.py` | 일정·승인·단계 보상 규칙을 기존 저장 계층에 통합 | 인증·기존 데이터·effects와 업무 데이터의 단일 기준 마련 |
| `tests/test_workflow.py` | 그래프·병렬 준비·승인·일정·보상 검사를 도입 | 기존 서버 API·프론트 계약을 거치는 통합 검사 추가 |
| topology 및 내보내기 코드 | 실제 컴파일 그래프 기반 설계 자료로 활용 | 현재 코드와 문서의 노드·엣지 일치 확인 |

프로토타입의 SQLiteStore와 현재 Store는 테이블 및 식별자 계약이 다르다.
같은 DB 파일에 양쪽을 연결하기 전에 스키마 소유권·이행·업무 저장 경계를 정한다.
`AsyncSqliteSaver`의 실행 복원과 업무 DB의 승인·일정·보상 기록은 역할을 나눠 연결한다.
현재 `/api/schedules`는 알림 예약 기능이며, 새 캘린더 일정 기능으로 그대로 간주하지 않는다.

## 7. 권장 반영 순서

기존 기반을 유지하면서 계약부터 바꾸면 화면과 그래프를 같은 기준으로 연결할 수 있다.

1. 이전 설계 문서를 이력으로 구분하고 새 요구·API 계약을 현재 기준으로 확정한다.
2. 목표·과업·단계·일정·완료·보상 모델과 신규 마이그레이션을 마련한다.
3. 새 LangGraph 패키지와 공통 서버 사이의 시작·재개·지원·저장 어댑터를 구현한다.
4. OpenAPI와 프론트 타입을 생성하고 상태 엔진·입력 큐를 새 계약에 연결한다.
5. 프로필·오늘 일정·과업·기록 화면을 구현하고 게임 테마를 선택한다.
6. 대체 화면·라우트가 동작하면 조건부 삭제 후보의 참조를 제거한다.
7. 서버·그래프·API·프론트 통합 검사를 통과한 뒤 파일 정리와 기능 변경을 구분해 커밋한다.

새 그래프를 넣기 전에 모든 기존 프론트 파일을 삭제할 필요는 없다.
새 제품 화면을 만들면서 공통 컴포넌트·저장·검사 코드를 필요한 만큼 옮겨 활용한다.

## 8. 검수 방법과 확인 결과

파일 목록·설정·import·라우트·DB 호출·화면 호출부와 새 프로토타입의 흐름을 대조했다.
전체 109개 파일을 분류했으며, 주요 서비스·상태 엔진·승인·완료 로직은 구현을 읽어 판단했다.
잠금 파일·생성 계약은 삭제 가능 코드가 아니라 재현성과 연동의 산출물로 구분했다.
이미지 8개는 참조·용도를 기준으로 분류했으며 새 테마의 시각 평가를 수행한 것은 아니다.

| 확인 항목 | 결과 |
|---|---|
| 검수 시작 시 Git 변경 | 없음 |
| 파일별 분류 범위 | 추적 파일 109개, 누락·중복 0개 |
| Python 구문 확인 | 추적 Python 파일 13개 파싱 성공 |
| JSON 구문 확인 | 추적 JSON 파일 8개 파싱 성공 |
| 공통 서버 회귀 검사 | pytest 17개 통과 |
| OpenAPI 원본 대조 | export_openapi --check 통과 |
| 미참조 이미지 확인 | splash-icon.png의 파일명 참조 0건 |
| 프론트 실행 검사 | 이번 검수에서는 실행하지 않음 |
| 원본 파일 변경 | SHA-256 대조 기준 109개 모두 유지 |

서버 검사는 기존 격리 Python 환경을 사용해 현재 저장소의 테스트를 실행했다.
현재 환경을 새로 설치하거나 원본 코드·잠금 파일을 변경하지 않았다.
17개 통과는 공통 서버의 현재 동작에 대한 결과이며 새 LangGraph 통합 완료를 의미하지 않는다.
별도 프로토타입의 28개 통과는 외부 검증 기록으로 참조했으며 이번 검수에서 재실행하지 않았다.

## 9. 전체 파일별 판정

각 항목의 경로는 저장소 루트 기준이다.
CSV에는 같은 판정과 선행 조건, 검수 당시 SHA-256을 포함했다.

### 보존 · 46개

| 파일 | 근거·적용 방향 | 선행 조건·의존 관계 |
|---|---|---|
| [`.editorconfig`](<../../.editorconfig>) | 들여쓰기·개행 규칙은 제품 도메인과 독립적이다. | — |
| [`.gitignore`](<../../.gitignore>) | 비밀정보·DB·의존성·빌드 산출물을 추적 대상에서 제외하는 규칙을 유지한다. | — |
| [`.nvmrc`](<../../.nvmrc>) | 현재 Expo 앱의 Node 24 실행 기준을 보존한다. | 향후 SDK 변경 시 package.json 및 CI와 함께 갱신한다. |
| [`mobile/.env.example`](<../../mobile/.env.example>) | 예시/API 모드와 서버 주소 설정의 틀을 유지한다. | — |
| [`mobile/.gitignore`](<../../mobile/.gitignore>) | 네이티브·웹 빌드와 로컬 비밀정보 제외 규칙을 유지한다. | — |
| [`mobile/.prettierignore`](<../../mobile/.prettierignore>) | 생성 파일과 형식 검사 제외 경계를 유지한다. | — |
| [`mobile/.prettierrc.json`](<../../mobile/.prettierrc.json>) | 팀 코드 형식 설정을 유지한다. | — |
| [`mobile/AGENTS.md`](<../../mobile/AGENTS.md>) | Expo 작업·검사·생성 파일 관리 지침을 유지한다. | — |
| [`mobile/LICENSE`](<../../mobile/LICENSE>) | 기존 코드 재사용에 필요한 라이선스 고지를 보존한다. | — |
| [`mobile/assets/android-icon-background.png`](<../../mobile/assets/android-icon-background.png>) | app.json에서 참조하는 플랫폼 아이콘으로, 대체 자산이 마련될 때까지 보존한다. | 시각 테마 확정 후 자산과 app.json을 함께 교체한다. 현재 삭제 대상이 아니다. |
| [`mobile/assets/android-icon-foreground.png`](<../../mobile/assets/android-icon-foreground.png>) | app.json에서 참조하는 플랫폼 아이콘으로, 대체 자산이 마련될 때까지 보존한다. | 시각 테마 확정 후 자산과 app.json을 함께 교체한다. 현재 삭제 대상이 아니다. |
| [`mobile/assets/android-icon-monochrome.png`](<../../mobile/assets/android-icon-monochrome.png>) | app.json에서 참조하는 플랫폼 아이콘으로, 대체 자산이 마련될 때까지 보존한다. | 시각 테마 확정 후 자산과 app.json을 함께 교체한다. 현재 삭제 대상이 아니다. |
| [`mobile/assets/favicon.png`](<../../mobile/assets/favicon.png>) | app.json에서 참조하는 플랫폼 아이콘으로, 대체 자산이 마련될 때까지 보존한다. | 시각 테마 확정 후 자산과 app.json을 함께 교체한다. 현재 삭제 대상이 아니다. |
| [`mobile/assets/icon.png`](<../../mobile/assets/icon.png>) | app.json에서 참조하는 플랫폼 아이콘으로, 대체 자산이 마련될 때까지 보존한다. | 시각 테마 확정 후 자산과 app.json을 함께 교체한다. 현재 삭제 대상이 아니다. |
| [`mobile/eslint.config.js`](<../../mobile/eslint.config.js>) | 기존 Expo·TypeScript 검사 설정을 유지한다. | — |
| [`mobile/playwright.unit.config.ts`](<../../mobile/playwright.unit.config.ts>) | 상태 엔진 단위 검사의 실행 설정을 유지한다. | — |
| [`mobile/src/api/errors.ts`](<../../mobile/src/api/errors.ts>) | API 오류의 구조화된 표현은 화면 도메인과 독립적으로 활용한다. | — |
| [`mobile/src/components/Icon.tsx`](<../../mobile/src/components/Icon.tsx>) | 공통 벡터 아이콘 인터페이스를 재사용한다. | — |
| [`mobile/src/components/ui/Button.tsx`](<../../mobile/src/components/ui/Button.tsx>) | 버튼과 터치·접근성 표현을 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/Card.tsx`](<../../mobile/src/components/ui/Card.tsx>) | 카드·태그·행·구분선 등 화면 구성 요소를 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/Choice.tsx`](<../../mobile/src/components/ui/Choice.tsx>) | 라디오·체크·스위치·칩을 프로필과 계획 선택에 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/DataTable.tsx`](<../../mobile/src/components/ui/DataTable.tsx>) | 표·간단한 막대 표현을 기록·목표 요약에 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/Feedback.tsx`](<../../mobile/src/components/ui/Feedback.tsx>) | 알림·대화상자·하단 선택창·로딩 표현을 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/Navigation.tsx`](<../../mobile/src/components/ui/Navigation.tsx>) | 상단 탐색·단계 표시·페이지 이동 요소를 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/Rating.tsx`](<../../mobile/src/components/ui/Rating.tsx>) | 선택형 점수 입력 컴포넌트를 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/TextField.tsx`](<../../mobile/src/components/ui/TextField.tsx>) | 텍스트·선택·시간 입력 컴포넌트를 재사용한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/components/ui/index.ts`](<../../mobile/src/components/ui/index.ts>) | 공통 UI export 진입점을 유지한다. | 서버·세션 모델을 직접 참조하지 않는 공통 UI 계층이다. |
| [`mobile/src/design/index.ts`](<../../mobile/src/design/index.ts>) | 반응형 레이아웃과 디자인 값 접근 구조를 재사용한다. | — |
| [`mobile/src/design/korean.ts`](<../../mobile/src/design/korean.ts>) | 한국어 조사 처리 유틸리티를 유지한다. | — |
| [`mobile/src/state/usePersistentDraft.ts`](<../../mobile/src/state/usePersistentDraft.ts>) | 입력 초안 저장·복원 훅을 새 프로필·목표 입력에도 활용한다. | — |
| [`mobile/src/storage/persistence.native.ts`](<../../mobile/src/storage/persistence.native.ts>) | SecureStore 키와 SQLite 기반 네이티브 저장 어댑터를 유지한다. | — |
| [`mobile/src/storage/persistence.ts`](<../../mobile/src/storage/persistence.ts>) | IndexedDB 기반 웹 저장 어댑터를 유지한다. | — |
| [`mobile/src/storage/types.ts`](<../../mobile/src/storage/types.ts>) | 플랫폼별 저장 기능을 분리하는 인터페이스를 유지한다. | — |
| [`mobile/tsconfig.json`](<../../mobile/tsconfig.json>) | 엄격한 TypeScript 검사와 경로 설정을 유지한다. | — |
| [`server/.python-version`](<../../server/.python-version>) | Python 실행 버전 고정을 유지한다. | — |
| [`server/app/__init__.py`](<../../server/app/__init__.py>) | 앱 패키지 경계를 유지한다. | — |
| [`server/app/db.py`](<../../server/app/db.py>) | SQLite WAL·외래키·짧은 트랜잭션·순차 마이그레이션 기반을 보존한다. | 업무 DB와 체크포인트 저장소의 역할은 통합 설계에서 명확히 나눈다. |
| [`server/app/errors.py`](<../../server/app/errors.py>) | 구조화된 도메인 오류 표현을 유지한다. | — |
| [`server/migrations/001_initial.sql`](<../../server/migrations/001_initial.sql>) | 세션·계획·활동·성장·알림의 최초 스키마 이력이다. | 기존 이력을 수정·삭제하지 않고 새 마이그레이션을 추가한다. DB 파일 삭제로 대체하지 않는다. |
| [`server/migrations/002_experience.sql`](<../../server/migrations/002_experience.sql>) | 설정·체크인·평가·회고 데이터의 기존 스키마 이력이다. | 기존 이력을 수정·삭제하지 않고 새 마이그레이션을 추가한다. DB 파일 삭제로 대체하지 않는다. |
| [`server/migrations/003_workflow.sql`](<../../server/migrations/003_workflow.sql>) | 승인·요청 처리·출력 등의 스키마 이력이다. | 기존 이력을 수정·삭제하지 않고 새 마이그레이션을 추가한다. DB 파일 삭제로 대체하지 않는다. |
| [`server/migrations/004_frontend_contract.sql`](<../../server/migrations/004_frontend_contract.sql>) | 상태 버전·승인 구간·effects ACK 등 기존 계약 확장의 이력이다. | 기존 이력을 수정·삭제하지 않고 새 마이그레이션을 추가한다. DB 파일 삭제로 대체하지 않는다. |
| [`server/scripts/export_openapi.py`](<../../server/scripts/export_openapi.py>) | 서버 모델·라우트를 계약 파일로 생성하고 일치 여부를 검사하는 경로를 보존한다. | — |
| [`server/tests/test_common_rules.py`](<../../server/tests/test_common_rules.py>) | 공통 입력 분류와 기존 DB 마이그레이션 보존 검사를 유지한다. | — |
| [`tools/contracts/package-lock.json`](<../../tools/contracts/package-lock.json>) | API 타입 생성 도구의 재현 가능한 설치를 유지한다. | — |
| [`tools/contracts/package.json`](<../../tools/contracts/package.json>) | OpenAPI에서 TypeScript 타입을 생성하는 도구 체계를 유지한다. | — |

### 수정 활용 · 52개

| 파일 | 근거·적용 방향 | 선행 조건·의존 관계 |
|---|---|---|
| [`.github/workflows/frontend.yml`](<../../.github/workflows/frontend.yml>) | 기존 프론트 검사 파이프라인을 재사용하고 서버 검사·계약 원본 검사·통합 여정을 추가한다. | 현재 paths에 server/**가 없고 실제 API journey 검사는 실행하지 않는다. |
| [`README.md`](<../../README.md>) | 목표·일정 관리 앱의 진입 문서로 바꾸고 현재 구현·별도 프로토타입 위치를 구분한다. | system_design_prototype.MD를 최신 설계처럼 연결하는 현재 안내를 교체한다. |
| [`convention.md`](<../../convention.md>) | 협업·Git·오류·승인·중복 처리 규칙은 재사용하고 도메인과 경로를 갱신한다. | 옛 펫·단일 활동·그래프 규약을 새 과업·단계·일정 계약과 대조한다. |
| [`docs/contracts/openapi.json`](<../../docs/contracts/openapi.json>) | 실행 서버에서 생성하는 API 계약 산출물을 유지한다. | server 모델·라우트 확정 후 export_openapi로 재생성한다. 수기 수정·단독 삭제 대상이 아니다. |
| [`docs/development/langgraph-workspace.md`](<../../docs/development/langgraph-workspace.md>) | 기존 런타임 제거 상태를 남기되 새 코드 도입 위치·실행법을 단계별로 갱신한다. | 현재 공통 서버와 외부 새 프로토타입의 상태를 혼동하지 않도록 한다. |
| [`mobile/README.md`](<../../mobile/README.md>) | 설치·실행 명령은 유지하고 새 화면과 계약·프로토타입 연결 상태를 설명한다. | — |
| [`mobile/app.json`](<../../mobile/app.json>) | Expo 플랫폼 설정을 유지하고 앱 명칭·브랜딩·기기 플러그인을 새 범위에 맞춘다. | 아이콘 5종이 실제 참조된다. 배포 식별자는 교체 필요성을 별도로 판단한다. |
| [`mobile/package-lock.json`](<../../mobile/package-lock.json>) | 설치 재현성을 위해 보존하고 의존성 변경 시 package.json과 함께 갱신한다. | 생성 파일이라는 이유로 삭제하지 않는다. |
| [`mobile/package.json`](<../../mobile/package.json>) | Expo·Router·TypeScript 기반을 유지하고 실제 사용하는 기기·알림 의존성과 새 검사 명령을 정리한다. | BLE·알림·햅틱 패키지 선언만으로 연동 구현이 완료된 것은 아니다. |
| [`mobile/playwright.config.ts`](<../../mobile/playwright.config.ts>) | 실제 API 연결 검사 구성을 유지하고 새 워크플로우 실행 조건으로 교체한다. | BA_MODEL_PROVIDER=demo는 현재 Settings에 없는 이전 설정이다. |
| [`mobile/playwright.preview.config.ts`](<../../mobile/playwright.preview.config.ts>) | 예시 모드 GUI 검사를 유지하고 새 시나리오와 화면에 연결한다. | — |
| [`mobile/src/api/client.ts`](<../../mobile/src/api/client.ts>) | 인증·시간 제한·오류 변환을 재사용하고 요청·응답을 새 API 계약으로 확장한다. | 현재 요청 타입과 SessionView 중심 연결을 그래프 시작·대기·재개 및 단계 완료에 맞춘다. |
| [`mobile/src/api/schema.d.ts`](<../../mobile/src/api/schema.d.ts>) | OpenAPI로부터 생성한 프론트 타입을 유지한다. | docs/contracts/openapi.json과 함께 생성 절차로 갱신한다. |
| [`mobile/src/api/sessionStorage.ts`](<../../mobile/src/api/sessionStorage.ts>) | SecureStore·웹 저장과 API 주소별 세션 분리를 재사용한다. | 사용자·환경 식별 및 기존 저장 키 이행 방식을 새 세션 계약과 맞춘다. |
| [`mobile/src/app/(tabs)/_layout.tsx`](<../../mobile/src/app/(tabs)/_layout.tsx>) | 탭 구조와 탐색 구현을 재사용하되 목표·일정·기록·게임의 새 정보 구조로 재편한다. | collection 삭제와 탭 등록 변경은 함께 처리한다. |
| [`mobile/src/app/(tabs)/chat.tsx`](<../../mobile/src/app/(tabs)/chat.tsx>) | 대화·선택형 답변·입력 UI를 Counselor 경로에 재사용한다. | 고양이 시각 요소와 단일 활동 상태 의존을 제거하고 새 응답 계약을 적용한다. |
| [`mobile/src/app/(tabs)/history.tsx`](<../../mobile/src/app/(tabs)/history.tsx>) | 날짜·결과별 기록 목록을 재사용하고 목표·과업·단계 연결을 추가한다. | — |
| [`mobile/src/app/(tabs)/index.tsx`](<../../mobile/src/app/(tabs)/index.tsx>) | 홈 화면 골격을 오늘 일정·과업 우선순위·선택한 실행 단계 중심으로 다시 구성한다. | 현재 단일 활동·대안·펫 성장 배치를 새 제품 화면으로 그대로 사용하지 않는다. |
| [`mobile/src/app/_layout.tsx`](<../../mobile/src/app/_layout.tsx>) | Provider·안전 영역·온보딩·지원 화면의 진입 제어를 재사용한다. | 새 탐색 경로와 명시적 지원 복귀 동작을 반영한다. |
| [`mobile/src/app/journal.tsx`](<../../mobile/src/app/journal.tsx>) | 기록·회고 표시를 목표 진행·일정 조정 검토에 재사용한다. | PHQ-9 영역과 펫 중심 문구는 핵심 회고에서 분리한다. |
| [`mobile/src/app/onboarding.tsx`](<../../mobile/src/app/onboarding.tsx>) | 선택형 입력·초안 저장을 재사용하고 가치·성향·루틴·월/주/일 목표 입력으로 재구성한다. | 기존 이름·말투·단일 목표 중심 완료 조건을 변경한다. |
| [`mobile/src/app/record.tsx`](<../../mobile/src/app/record.tsx>) | 기록 상세·결과 수정 UI를 단계 단위 기록에 연결한다. | 기록 변경과 보상 정정의 처리 권한·중복 규칙을 서버 계약에 명시한다. |
| [`mobile/src/app/settings.tsx`](<../../mobile/src/app/settings.tsx>) | 알림·모션·기기·개발 모드 설정을 재사용한다. | 펫 설정·평가 화면 진입은 새 범위와 맞추고 기기 설정을 실제 어댑터에 연결한다. |
| [`mobile/src/app/support.tsx`](<../../mobile/src/app/support.tsx>) | 지원 화면을 유지하고 사용자 복귀 선택 후 새 입력으로 돌아오는 경로를 구현한다. | 현재 종료 버튼은 preview에만 있다. API 모드의 복귀를 서버 및 상태 엔진과 함께 처리한다. |
| [`mobile/src/app/workflow.tsx`](<../../mobile/src/app/workflow.tsx>) | 개발 시나리오·가상 클리커·상태 확인 화면의 도구적 가치를 재사용한다. | 옛 노드·모델·단일 활동 시나리오를 새 14개 노드·단계 완료 흐름으로 교체한다. |
| [`mobile/src/components/ActivityFlow.tsx`](<../../mobile/src/components/ActivityFlow.tsx>) | 어려움·휴식·축소·변경·회고 입력 패턴을 재사용한다. | 현재 활동 대신 선택한 과업·단계·계획 버전을 전달한다. |
| [`mobile/src/components/DailyCheckin.tsx`](<../../mobile/src/components/DailyCheckin.tsx>) | 간단한 현재 컨디션 입력은 계획 조건 입력에 활용할 수 있다. | 프로필·루틴 및 가용 시간과 구분하며 매번 필수 단계로 고정하지 않는다. |
| [`mobile/src/components/Page.tsx`](<../../mobile/src/components/Page.tsx>) | 안전 영역·키보드·스크롤·동기화 오류·재시도 안내를 재사용한다. | 단일 활동·느루 문구와 새 요청 상태를 정리한다. |
| [`mobile/src/components/Scene.tsx`](<../../mobile/src/components/Scene.tsx>) | Stage·Voice 등 표현 컴포넌트의 구조는 재사용한다. | 펫 전용 장면과 색 표현을 새 테마에 맞춘다. 여러 화면의 참조가 있어 전체 삭제하지 않는다. |
| [`mobile/src/components/SupportCard.tsx`](<../../mobile/src/components/SupportCard.tsx>) | 외부 지원 선택을 제공하는 UI를 유지한다. | 새 지원 상태·복귀 동작과 문구를 맞춘다. PHQ-9 기능 선택 여부와 별개이다. |
| [`mobile/src/components/format.ts`](<../../mobile/src/components/format.ts>) | 날짜·결과 표시 함수를 새 과업·단계 상태 이름과 시간 표현에 맞춘다. | — |
| [`mobile/src/design/tokens.ts`](<../../mobile/src/design/tokens.ts>) | 타이포·간격·터치 크기·모션 기준은 보존하고 새 GUI 색상·테마를 적용한다. | 땅파기와 Universe 중 하나를 이미 확정한 것으로 처리하지 않는다. |
| [`mobile/src/state/SessionProvider.tsx`](<../../mobile/src/state/SessionProvider.tsx>) | React와 상태 엔진을 연결하는 Provider를 재사용한다. | 입력 시각·task/step/occurrence·버전을 명시하고 새 요청/재개/완료 액션을 연결한다. |
| [`mobile/src/state/preview.ts`](<../../mobile/src/state/preview.ts>) | 공유 타입·기본값·가치 선택 항목을 분리한 뒤 목표·일정용 합성 데이터와 reducer로 교체한다. | 현재 Provider·홈·온보딩 등이 참조하므로 예시 파일이라는 이유로 통째로 삭제하지 않는다. |
| [`mobile/src/state/sessionEngine.ts`](<../../mobile/src/state/sessionEngine.ts>) | 선저장·영속 큐·재시도·동일 ID 재전송·모드 분리를 유지한다. | SessionView 단일 응답 전제와 held 누적을 새 대기/재개·명시적 지원 복귀·상태 버전 처리로 바꾼다. |
| [`mobile/src/theme.ts`](<../../mobile/src/theme.ts>) | 공통 스타일을 재사용하고 새 디자인 토큰과 화면 요구에 맞춘다. | — |
| [`mobile/tests/gui.spec.ts`](<../../mobile/tests/gui.spec.ts>) | 폭별 배치·모션 감소·지원·입력 검사를 유지하고 기존 펫 문구·화면 단정을 교체한다. | — |
| [`mobile/tests/journey.spec.ts`](<../../mobile/tests/journey.spec.ts>) | 실제 API를 사용하는 전체 흐름 검사를 새 목표·단계·일정 여정으로 바꾼다. | 현재 서버에서 계획 관련 API는 503이므로 구형 정상 계획 시나리오를 그대로 통과 기준으로 삼지 않는다. |
| [`mobile/tests/mvp.spec.ts`](<../../mobile/tests/mvp.spec.ts>) | 재시작·오프라인·중복 입력 검사를 유지하고 새 화면·완료 대상을 반영한다. | — |
| [`mobile/tests/session-engine.spec.ts`](<../../mobile/tests/session-engine.spec.ts>) | 영속 큐·순서·중복·사용자/모드 분리 검사를 유지한다. | 새 interrupt 응답과 명시적 지원 복귀·입력 당시 시각 보존 검사를 추가한다. |
| [`server/.env.example`](<../../server/.env.example>) | DB·CORS 설정을 유지하고 새 모델 제공자·실행 설정을 실제 구현과 함께 추가한다. | — |
| [`server/AGENTS.md`](<../../server/AGENTS.md>) | 공통 서버의 멱등성·소유권·DB 보존 지침을 유지한다. | 새 런타임 도입 후 제거 상태 안내와 검사 대상만 실제 구조에 맞게 갱신한다. |
| [`server/README.md`](<../../server/README.md>) | 공통 서버 실행 안내를 보존하고 새 워크플로우 통합 절차·API 상태를 갱신한다. | — |
| [`server/app/config.py`](<../../server/app/config.py>) | Pydantic 환경 설정 기반을 유지하고 새 그래프·모델·체크포인트 설정을 추가한다. | — |
| [`server/app/main.py`](<../../server/app/main.py>) | FastAPI 수명주기·인증·라우팅 기반을 유지한다. | 새 그래프 시작/재개·단계 완료·지원 복귀 연결과 응답 계약을 추가한다. |
| [`server/app/models.py`](<../../server/app/models.py>) | Pydantic 검증과 이벤트/effects 표현을 활용하되 단일 활동 도메인을 교체한다. | Profile→Goals→Tasks→Steps→Schedule과 여러 interrupt 응답을 표현한다. |
| [`server/app/safety.py`](<../../server/app/safety.py>) | 공통 입력 확인·도움 요청 분기를 유지하고 새 요청 구조와 정책에 맞춘다. | 새 프로토타입의 안전 콜백과 공통 지원 전환의 책임을 한 곳에서 정한다. |
| [`server/app/service.py`](<../../server/app/service.py>) | 중복 요청·인증된 소유권·출력 ACK·지원 우선 처리의 공통 코드를 재사용한다. | 503 임시 분기와 전체 활동 완료·성장 1회 규칙을 새 그래프 및 단계 보상 계약으로 교체한다. |
| [`server/app/store.py`](<../../server/app/store.py>) | 인증·승인 이력·출력 의도·중복 반영 방지 저장 로직을 재사용한다. | 모든 기존 계획 일괄 정지·단일 active_plan·성장 집계를 목표/과업/단계별 저장으로 교체한다. |
| [`server/pyproject.toml`](<../../server/pyproject.toml>) | FastAPI 기반을 유지하고 새 LangGraph 패키지 및 검사 의존성을 명시한다. | 별도 프로토타입 pyproject를 그대로 덮어쓰지 않는다. |
| [`server/tests/test_common_server.py`](<../../server/tests/test_common_server.py>) | 인증·중복·지원·완료 기록 검사를 보존하고 새 도메인 fixture를 적용한다. | 런타임 제거 확인용 503 기대값은 새 기능 연결 시 정상 흐름 검증으로 교체한다. |
| [`server/uv.lock`](<../../server/uv.lock>) | 서버 설치 재현성을 위해 보존하고 pyproject 변경 후 다시 잠근다. | 프로토타입 uv.lock을 덮어써 FastAPI 의존성을 잃지 않도록 통합한다. |

### 이력 보존·아카이브 후보 · 5개

| 파일 | 근거·적용 방향 | 선행 조건·의존 관계 |
|---|---|---|
| [`docs/architecture/agentic-system-core-summary.md`](<../../docs/architecture/agentic-system-core-summary.md>) | 8개 노드·messages reducer·역할별 하위 그래프·옛 실행 예산을 설명하는 이전 설계 기록이다. | 아카이브 이동 시 현재 문서 링크를 새 14개 노드 설계로 교체한다. |
| [`docs/frontend-mvp.md`](<../../docs/frontend-mvp.md>) | 기존 네 탭·느루·하루 활동 UX의 구현 이력을 보존한다. | 재시작·재전송·승인 검증 기준은 새 개발 문서에 옮긴다. |
| [`docs/frontend-mvp/completion-restored.png`](<../../docs/frontend-mvp/completion-restored.png>) | 이전 UI의 완료·복원 화면 증빙으로 보존한다. | 새 화면 설명에서 최신 화면으로 재사용하지 않는다. |
| [`docs/frontend-mvp/home-390.png`](<../../docs/frontend-mvp/home-390.png>) | 이전 UI의 모바일 홈 증빙으로 보존한다. | docs/frontend-mvp.md와 함께 참조를 유지한다. |
| [`system_design_prototype.MD`](<../../system_design_prototype.MD>) | BATD-R·PHQ-9·기존 단일 활동 앱의 설계와 참고문헌을 이전 버전으로 보존한다. | 새 목표·일정 설계의 현재 문서와 분리하고 root README 링크를 갱신한다. |

### 미참조 삭제 후보 · 1개

| 파일 | 근거·적용 방향 | 선행 조건·의존 관계 |
|---|---|---|
| [`mobile/assets/splash-icon.png`](<../../mobile/assets/splash-icon.png>) | 추적된 텍스트 파일과 app.json에서 파일명 참조가 발견되지 않았다. | 생성 규칙·별도 네이티브 설정에서 사용할 계획이 없는지 확인 후 삭제 가능하다. 이번 작업에서는 보존한다. |

### 대체 후 삭제 후보 · 5개

| 파일 | 근거·적용 방향 | 선행 조건·의존 관계 |
|---|---|---|
| [`mobile/src/app/(tabs)/collection.tsx`](<../../mobile/src/app/(tabs)/collection.tsx>) | 성장 수치 0·5·12에 연결된 고양이 도감 화면으로 새 목표·게임 구조와 다르다. | 새 게임 화면과 탐색 구성을 마련한 뒤 탭·UI 테스트를 함께 교체한다. 게임 테마는 아직 선택 대상이다. |
| [`mobile/src/app/assessment.tsx`](<../../mobile/src/app/assessment.tsx>) | PHQ-9 전용 입력 화면은 새 목표·일정 관리 핵심 범위에서 분리할 후보이다. | 평가 기능 제외를 결정한 뒤 settings 링크·layout 예외·API·예시·테스트를 함께 정리한다. 지원 기능은 유지한다. |
| [`mobile/src/assets/neuru.ts`](<../../mobile/src/assets/neuru.ts>) | 기존 라벤더 고양이 SVG로, 새 게임 시각 자산이 정해진 뒤 교체할 후보이다. | CatCompanion이 직접 참조한다. 단독 삭제하지 않는다. |
| [`mobile/src/components/CatCompanion.tsx`](<../../mobile/src/components/CatCompanion.tsx>) | 고양이 외형과 기존 성장 반응을 구현하는 전용 컴포넌트이다. | 홈·대화·온보딩·도감의 호출부를 대체하고 모션 감소·지원 상태 반응 제어는 공통 기능으로 추출한다. |
| [`server/app/guidance.py`](<../../server/app/guidance.py>) | VALUE→GOAL→TIME→PLACE 입력 흐름은 새 프로필 및 그래프 질문·재개 흐름으로 대체할 후보이다. | main.py의 import·생성·두 guidance 라우트, OpenAPI·타입을 함께 교체한다. 질문 문구는 필요한 것만 이관한다. |
