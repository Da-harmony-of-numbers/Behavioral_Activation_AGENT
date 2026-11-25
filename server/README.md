# Goal workflow server

## 습관 워크플로우

앱의 오늘의 미션은 `HABIT` 요청으로 시작한다. 습관을 바꾸려면 `HABIT_SETUP`, 회고는 `HABIT_REVIEW`, 질문은 `HABIT_CHAT`을 사용한다. 이전 목표 계획 요청과 승인 대기 체크포인트는 저장된 최초 요청의 intent로 그래프를 선택해 재개한다.

| 실행 단계 | 담당 및 처리 |
| --- | --- |
| SafetyGuardNode → StageRouterNode | 지원 요청을 우선 처리한다. 같은 날짜에 승인한 미션이 있으면 기존 계획을 반환한다. |
| ScheduleContextNode → HabitSetupNode | 허용 시간과 가치를 확인한다. 첫날에는 사용자가 반복할 습관을 선택하고 이후에는 저장한 습관을 사용한다. |
| DailyMissionNode | Habit Agent가 실천할 행동 하나와 이유를 반환한다. 과거 기록은 사용자·습관 범위의 읽기 도구 `get_habit_history`로 조회한다. 에너지가 낮으면 예상 시간을 최대 5분으로 제한한다. |
| ScheduleProposalNode | 코드가 사용자 가용 시간과 등록된 일정으로 충돌 없는 시간 후보를 계산한다. Schedule Agent는 `find_available_slots`로 현재 후보를 조회하고 인덱스를 제안한다. |
| UserConfirmationNode → PlanCommitNode | 승인·시간 변경·행동 축소·휴식을 기다린다. 시간 변경은 시간 제안으로, 축소는 행동 제안으로 돌아간다. 승인 때에는 초안 ID·버전, 일정 버전, 활성 습관과 날짜별 중복을 검증한다. |
| ReviewAndAdjustNode | 완료 이력·자가평가·회고로 다음 행동을 논의한다. 기록, 휴식, 재계획 중 사용자가 선택한다. |

계획 노드는 순차 실행하며 상태에서 바뀐 키만 반환한다. 체크포인터는 승인 대기를 복원하고, SQLite 업무 저장소는 습관·날짜별 미션·경험을 다음 요청까지 보관한다. 모델 호출 결과는 스레드·역할·입력별로 캐시한다. 시간과 행동 수정에는 기본 4회의 상한이 있다.

앱에서 승인된 단계의 전후 점수는 선택 사항이다. `POST /api/goals/experience`는 계획 ID·버전·단계 ID와 `before` 또는 `after`를 받는다. 완료 전에는 기분·에너지, 완료 후에는 즐거움·성취감도 기록할 수 있다. 기분 변화는 양쪽 기분 점수가 있을 때 계산한다. 완료·보상은 기존 이벤트 ID와 단계 중복 검사를 사용한다.

[Habit Agent](../docs/architecture/habit-agent-persona.md)와 [Schedule Agent](../docs/architecture/schedule-agent-persona.md)의 ‘시스템 프롬프트’가 실제 모델 지시문의 원본이다. 두 HTML 주석 사이의 본문을 수정한다. 소스 실행 시 서버를 재시작하고, 패키지 배포 시 다시 빌드해 배포한다. 새 모델 호출부터 반영되며, 재개한 요청은 이미 사용자에게 제시한 후보를 캐시에서 복원한다. 기본 데모 모드는 모델 호출 없이 정해진 예시를 반환한다.

기본 실행은 API 키가 필요 없는 데모 제공자를 사용한다. 실제 모델로 실행하려면 서버 환경에 `ANTHROPIC_API_KEY`와 사용 가능한 모델 ID인 `BA_HABIT_MODEL`을 설정하고, server 디렉터리에서 아래 명령을 사용한다.

```sh
uv run --with langchain-anthropic uvicorn app.main:app --workers 1
```

자동 검사는 합성 데이터와 도구 호출 테스트 모델을 사용한다. 외부 캘린더에서 받은 일정은 기존 calendar API로 등록할 수 있다. 캘린더 공급자 로그인·동기화와 게임 진화 임곗값은 별도 기능이다. 현재 토폴로지는 [Graph API 내보내기](../diagrams/native/habit-workflow.mmd)에서 확인할 수 있다.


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

## 저장 경계

- `app.db`: 인증 세션·설정·이전 기록·지원 상태·출력 명령/ACK.
- `goals.db`: 목표 워크플로우의 요청·계획·일정·단계 완료·보상·재전송 영수증.
- `goal-checkpoints.db`: LangGraph 대기·재개 지점.

지원 상태의 권위는 공통 세션에 있습니다. 이전 실행은 지원 epoch 변경 후 재개되지 않습니다.
신규 목표 데이터를 이전 단일 활동 테이블에 이중 기록하지 않습니다.
기존 마이그레이션 001~004와 데이터는 그대로 유지합니다.

## 검사

```sh
uv run ruff check app goal_workflow tests scripts
uv run ruff format --check app goal_workflow tests scripts
uv run pytest -q
uv run python -m scripts.export_openapi --check
uv run python -m scripts.export_goal_graphs
uv run python examples/goal_workflow/demo.py
```

API 계약 변경 후에는 `uv run python -m scripts.export_openapi`를 실행하고,
저장소 루트에서 `npm --prefix tools/contracts run generate`로 프론트 타입도 갱신합니다.
