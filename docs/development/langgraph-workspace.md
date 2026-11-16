# LangGraph 개발 및 관리

프론트엔드와 LangGraph 서버를 같은 Git 저장소에서 관리한다. 이 디렉터리는 앱과 서버의 공동 개발 기준본이다.

## 로컬 기준 경로

`/Users/idohyeon/Desktop/과제/Interactive Intelligent System/dev/Frontend`

```text
Frontend/
├── mobile/                         # Expo 프론트엔드
├── server/
│   ├── app/agent/                  # LangGraph 워크플로우와 에이전트
│   ├── app/service.py              # API 요청, 승인 재개, 클리커·지원 처리
│   ├── app/store.py                # 업무 저장 및 중복 반영 제어
│   ├── tests/                     # 서버·역할·복원 검사
│   ├── migrations/                # SQLite 변경 이력
│   └── uv.lock                    # 고정된 서버 의존성
├── docs/architecture/             # 설계 문서
├── docs/contracts/openapi.json    # 서버에서 생성한 API 계약
└── artifacts/agentic-system/      # 편집 가능한 요약 문서
```

## 수정할 파일

| 변경 영역 | 수정 위치 |
|---|---|
| 부모 노드와 조건부 경로 | `server/app/agent/graph.py` |
| 공유 상태와 실행 의존성 | `server/app/agent/state.py` |
| 역할별 조회 도구와 추론 흐름 | `server/app/agent/subgraphs.py` |
| 가치·경험의 병렬 준비와 합류 | `server/app/agent/orchestration.py` |
| 역할별 입력·결과 계약 | `server/app/agent/contracts.py` |
| 모델 공급자·구조화 출력·검증 | `server/app/agent/llm.py` |
| 호출 횟수·동시성·기한 | `server/app/agent/budget.py` |
| 입력 안전 검사 | `server/app/agent/safety.py` |
| 클리커·완료·지원·출력 ACK | `server/app/service.py`, `server/app/store.py` |

## 실행

Python 3.12를 사용한다. 저장소 루트에서 다음을 실행한다.

```bash
cd server
uv sync --frozen
uv run python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

기본 demo 모드는 외부 모델 키 없이 실행한다. 실제 모델 설정은 `server/.env.example`을 기준으로 로컬 `.env`에 기록한다. 단일 서버 프로세스에서 `app.db`와 `checkpoints.db`를 관리한다. 두 파일은 실행 데이터이며 Git 추적 대상에서 제외한다.

## API와 기기 연동

- 앱의 활동 선택과 승인은 그래프에 연결하고, 완료·교감 입력은 공통 서버에서 처리한다.
- 입력 시점의 계획 ID와 버전을 유지한다. 재전송은 같은 요청 ID를 사용한다.
- 승인 대기는 동일 thread에서 재개하며, 최신 계획과 지원 상태를 다시 확인한다.
- 도움 요청은 `enter_support()`로 연결한다. 일반 출력 보류와 지원 상태 저장은 서버가 담당한다.
- 출력 명령은 effect ID로 식별하고 앱·기기의 실행 결과를 ACK로 전달한다. 실제 BLE 전송은 프론트엔드 실행기가 담당한다.

## 변경 후 검증

`server/`에서 실행한다.

```bash
uv run ruff check app tests scripts
uv run ruff format --check app tests scripts
uv run pytest -q
uv run python -m scripts.export_openapi --check
```

API가 바뀐 경우 먼저 `uv run python -m scripts.export_openapi`로 계약을 생성한다. 저장소 루트에서 다음을 실행한다.

```bash
npm --prefix tools/contracts run generate
npm --prefix mobile run typecheck
npm --prefix mobile run lint
npm --prefix mobile run test:unit
```

OpenAPI와 생성된 `mobile/src/api/schema.d.ts`를 같은 변경에 포함한다. 화면의 새 입력 흐름까지 바뀐 경우 GUI·사용자 여정 검사도 수행한다.

## Git 관리

Git 명령의 기준 위치는 `Frontend/`이다. 서버 하위에 별도 저장소를 만들지 않는다. 작업 브랜치에서 관련 서버 코드·검사·계약·문서를 함께 커밋한다. `git diff --cached`로 포함 범위를 확인한 뒤 해당 브랜치에 push한다. 환경 설정, 데이터베이스, 의존성 설치 폴더는 로컬에 유지한다.

## 확인한 기준

2026-11-16 로컬 환경: Python 3.12.13, LangGraph 1.2.20, langchain-core 1.7.6, SQLite checkpointer 3.1.3.

서버 테스트 68개, Ruff 검사, OpenAPI 일치 검사를 통과했다. 실제 외부 모델·물리 BLE 장치의 검사는 별도 연결 환경에서 수행한다.
