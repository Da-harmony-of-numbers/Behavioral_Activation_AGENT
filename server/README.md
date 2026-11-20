# Goal workflow server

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
