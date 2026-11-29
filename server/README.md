# Goal workflow server

## Main Workflow

앱의 오늘의 미션은 `HABIT` 요청으로 시작한다. 습관을 바꾸려면 `HABIT_SETUP`, 회고는 `HABIT_REVIEW`, 질문은 `HABIT_CHAT`을 사용한다. 새 PLAN 요청도 Main Workflow로 진입해 상세 계획 서브그래프를 호출한다. 앱을 다시 열면 같은 Main Workflow 스레드에서 승인 대기를 복원한다.

| 실행 단계 | 담당 및 처리 |
| --- | --- |
| ReadinessCheckNode | 첫 방문에는 가치 입력 후 PHQ-9와 별도의 현재 안전 질문을 확인한다. HABIT_CHECK는 이 과정만 마치고 첫 목표 화면으로 돌아간다. |
| DetailRequestNode → DetailedPlanSubgraph → DetailDraftNode | 코드가 선택한 가치·목표·과업·가용 시간과 해당 과업의 완료 횟수를 모은다. Step Builder가 단계를 제안하면 코드가 일정 배치와 안내를 맡는다. 부모가 초안을 저장하고 승인을 받는다. |
| SafetyGuardNode / StageRouterNode | 지원 요청을 우선 처리한다. 같은 날짜에 승인한 미션이 있으면 기존 계획을 반환한다. |
| ScheduleContextNode → HabitSetupNode | 허용 시간과 가치를 확인한다. 첫날에는 사용자가 반복할 습관을 선택하고 이후에는 저장한 습관을 사용한다. |
| DailyMissionNode | Habit Agent가 실천할 행동 하나와 이유를 반환한다. 과거 기록은 사용자·습관 범위의 읽기 도구 `get_habit_history`로 조회한다. 에너지가 낮으면 예상 시간을 최대 5분으로 제한한다. |
| ScheduleProposalNode | 코드가 사용자 가용 시간과 등록된 일정으로 충돌 없는 시간 후보를 계산한다. Schedule Agent는 `find_available_slots`로 현재 후보를 조회하고 인덱스를 제안한다. |
| UserConfirmationNode → PlanCommitNode | 승인·시간 변경·행동 축소·휴식을 기다린다. 시간 변경은 시간 제안으로, 축소는 행동 제안으로 돌아간다. 승인 때에는 초안 ID·버전, 일정 버전, 활성 습관과 날짜별 중복을 검증한다. |
| ReviewAndAdjustNode | 완료 이력·자가평가·회고로 다음 행동을 논의한다. 기록, 휴식, 재계획 중 사용자가 선택한다. |

부모 노드는 요청에 따라 분기하며 상태에서 바뀐 키만 반환한다. 체크포인터는 승인 대기를 복원하고, SQLite 업무 저장소는 습관·날짜별 미션·경험을 다음 요청까지 보관한다. 모델 호출 결과는 스레드·역할·입력별로 캐시한다. 시간과 행동 수정에는 기본 4회의 상한이 있다.

앱에서 승인된 단계의 전후 점수는 선택 사항이다. `POST /api/goals/experience`는 계획 ID·버전·단계 ID와 `before` 또는 `after`를 받는다. 완료 전에는 기분·에너지, 완료 후에는 즐거움·성취감도 기록할 수 있다. 기분 변화는 양쪽 기분 점수가 있을 때 계산한다. 완료·보상은 기존 이벤트 ID와 단계 중복 검사를 사용한다.

[Habit Agent](../docs/architecture/habit-agent-persona.md)와 [Schedule Agent](../docs/architecture/schedule-agent-persona.md)의 ‘시스템 프롬프트’가 실제 모델 지시문의 원본이다. 두 HTML 주석 사이의 본문을 수정한다. 소스 실행 시 서버를 재시작하고, 패키지 배포 시 다시 빌드해 배포한다. 새 모델 호출부터 반영되며, 재개한 요청은 이미 사용자에게 제시한 후보를 캐시에서 복원한다. 기본 데모 모드는 모델 호출 없이 정해진 예시를 반환한다.

기본 실행은 API 키가 필요 없는 데모 제공자를 사용한다. 실제 모델로 실행하려면 서버 환경에 `ANTHROPIC_API_KEY`와 사용 가능한 모델 ID인 `BA_HABIT_MODEL`을 설정하고, server 디렉터리에서 아래 명령을 사용한다.

```sh
uv run --with langchain-anthropic uvicorn app.main:app --workers 1
```

자동 검사는 합성 데이터와 도구 호출 테스트 모델을 사용한다. 외부 캘린더에서 받은 일정은 기존 calendar API로 등록할 수 있다. 캘린더 공급자 로그인·동기화와 게임 진화 임곗값은 별도 기능이다. 현재 토폴로지는 [Graph API 내보내기](../diagrams/native/main-workflow.mmd)에서 확인할 수 있다.


FastAPI와 LangGraph를 같은 서버 패키지로 실행합니다.

```sh
uv sync --frozen
uv run python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

`BA_DATA_DIR`로 데이터를 저장할 디렉토리를 지정합니다. 기본값은 `data/`입니다.
동일 프로세스의 thread·사용자 잠금과 SQLite를 사용하는 시연용 단일 worker 구성입니다.
기본 역할 제공자는 `DemoRoles`입니다. 외부 LLM 호출 없이 승인·복원·보상 흐름을 실행합니다.

## 현재 API

`POST /api/sessions`에서 받은 Bearer token을 사용합니다.
`POST /api/goals/start`는 목표·프로필·과업·가용 시간과 요청 ID를 받습니다.
응답의 `goal_workspace.run.interrupts`에 선택·보완·승인 요청이 담깁니다.
`POST /api/goals/resume`는 thread ID, interrupt ID, 결정과 초안 ID·버전을 받습니다.
`POST /api/goals/complete`는 승인된 계획·버전·단계·원래 입력 시각을 받습니다.
`POST /api/goals/calendar`는 현재 세션의 외부 일정 창을 등록합니다.
`POST /api/goals/support-return`는 현재 지원 epoch와 사용자의 새 입력을 받습니다.
`GET /api/state`로 앱을 다시 열 때 같은 실행·계획·기록을 복원합니다.

새 API도 기존 `SessionView` 응답을 사용하고 `goal_workspace`를 추가합니다.
따라서 기존 영속 입력 큐와 오류 처리를 재사용합니다.
기존 인증·체크인·설정·이전 기록·effects/ACK API는 유지합니다.
이전 단일 활동 계획 API는 `WORKFLOW_UNAVAILABLE`로 명시적으로 구분합니다.
새 화면은 이 API를 호출하지 않습니다. `/api/guidance`와 평가 화면은 제거했습니다.

## 코드 구조

서버 코드는 모두 `app/` 패키지에 있고, 도메인마다 폴더가 하나씩 있습니다.

```
app/
  main.py        FastAPI 앱과 라우터 등록
  container.py   데이터베이스 → 저장소 → 서비스를 연결하는 유일한 곳
  core/          설정·오류·공통 함수
    database/    app.db와 마이그레이션, goals.db 연결·스키마·업그레이드
    idempotency/ app.db와 goals.db의 요청 처리 파이프라인
  domains/
    session/       세션 생성·인증·설정·삭제
    support/       안전 정책, 지원 보류와 복귀
    wellbeing/     체크인, PHQ-9, 상태 확인
    activity/      이전 활동 기록과 사용이 종료된 API
    notification/  출력 명령과 ACK, 알림 예약
    planning/      초안·승인·습관·날짜별 미션·일정
    practice/      단계 완료·보상·경험·회고
    world/         광장과 지구의 성장 규칙, 세계 이동
    workflow/      실행 시작과 재개, 스레드
      engine/      LangGraph 그래프와 역할 제공자
    workspace/     `/api/state`와 `/api/export`의 조회 모델
```

- **controller**는 HTTP 입출력만 담당합니다. 서비스 메서드를 요청 파이프라인에 넘기거나 서비스를 직접 호출합니다.
- **service**는 업무 규칙을 담당하고 트랜잭션의 범위를 정합니다. 다른 도메인의 서비스는 호출할 수 있지만 저장소는 사용하지 않습니다.
- **repository**는 SQL만 담당하고 자기 테이블에만 씁니다. 호출한 쪽의 연결을 그대로 사용합니다.
- **engine**은 `workflow/ports.py`에 정의된 기능과 스키마만 사용하며 데이터베이스에 직접 접근하지 않습니다.
- 재전송·안전·지원 보류 확인 순서는 파이프라인마다 한 곳에서 관리합니다.

import와 SQL에 관한 규칙은 `tests/test_architecture.py`에서 자동으로 검사합니다. 전체 규칙은 [AGENTS.md](AGENTS.md)에서 확인할 수 있습니다.

## 저장 경계

- `app.db`: 인증 세션·설정·이전 기록·지원 상태·출력 명령/ACK.
- `goals.db`: 목표 워크플로우의 요청·계획·일정·단계 완료·보상·재전송 영수증.
- `goal-checkpoints.db`: LangGraph 대기·재개 지점.

지원 상태의 권위는 공통 세션에 있습니다. 이전 실행은 지원 epoch 변경 후 재개되지 않습니다.
신규 목표 데이터를 이전 단일 활동 테이블에 이중 기록하지 않습니다.
기존 마이그레이션 001~004와 데이터는 그대로 유지합니다.

## 검사

```sh
uv run ruff check .
uv run ruff format --check .
uv run pytest -q
uv run python -m scripts.export_openapi --check
uv run python -m scripts.export_goal_graphs
uv run python examples/goal_workflow/demo.py
```

API 계약 변경 후에는 `uv run python -m scripts.export_openapi`를 실행하고,
저장소 루트에서 `npm --prefix tools/contracts run generate`로 프론트 타입도 갱신합니다.

## 실천 완료와 세계 이동

완료 응답의 `goal_workspace.next_step`은 방금 실천한 계획에 남은 첫 승인 단계를 가리킨다. 새 세계에서는 가치에 연결한 원래 과업의 실천 회차를 센다. 세계 1은 3회, 세계 2는 5회, 이후에는 2회씩 늘어난다. 화면은 `earth.departure_ready`로 이동 버튼을 열고, 실제 이동은 사용자가 요청할 때 처리한다. 기존 세계는 해당 세계가 끝날 때까지 주간 정책을 유지한다.

## 지원 이후 복귀

현재 위험을 밝힌 응답이나 선별 문항에서 지원이 필요해진 경우, 일반 복귀 요청은 서버가 보류한다. 전문 평가가 끝나면 서버 운영자가 해당 세션과 지원 회차에 외부 평가의 참조 번호를 기록한다. 운영 명령은 서버 데이터 디렉토리에 대한 쓰기 권한이 필요하다.

```sh
python -m scripts.record_support_review DATA_DIRECTORY SESSION_ID SUPPORT_EPOCH REVIEW_REFERENCE
```

이 명령은 지원 보류를 직접 해제하지 않는다. 사용자가 새 입력으로 복귀하고 서버가 같은 회차의 검토를 확인하면, 다시 현재 안전을 확인한다. 추가 위험 입력이 접수되면 이전 검토는 만료된다. [워크플로우 그림](../diagrams/README.md)
