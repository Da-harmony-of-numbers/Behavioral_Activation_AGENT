# Workflow server

부모 StateGraph의 8개 노드·18개 엣지와 네 전문 에이전트 하위 그래프를 실행합니다.
활동 초안을 저장한 뒤 사용자 승인에서 멈추고, 승인·수정·취소 요청으로 재개합니다.

가치 정리와 이력 검토는 같은 상태를 읽으며 병렬 실행합니다.
두 결과를 합친 뒤 활동 초안을 생성하고, 저장·승인·출력은 부모 코드가 담당합니다.
구현 구조와 API 연결은 [핵심 설계 요약](../docs/architecture/agentic-system-core-summary.md)에 정리했습니다.

## 실행

Python 3.12와 저장소의 `uv.lock`을 사용합니다. 서버 프로세스는 하나로 실행합니다.

```bash
cd server
cp .env.example .env
uv sync --frozen
uv run python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

기본 `BA_MODEL_PROVIDER=demo`는 API 키 없이 결정된 예시 출력을 사용합니다.
실제 호출은 `.env`에 `BA_MODEL_PROVIDER=anthropic`, `BA_MODEL_NAME`, `ANTHROPIC_API_KEY`를 설정합니다.
모델 ID는 사용하는 계정에서 제공하는 값을 입력합니다.
공급자 오류는 503/504로 반환하며, 요청 중에 demo 모드로 전환하지 않습니다.

- API 설명: `http://127.0.0.1:8000/docs`
- 데이터: `BA_DATA_DIR/app.db`, `BA_DATA_DIR/checkpoints.db`
- 마이그레이션: `migrations/001` → `002` → `003` → `004` 순서로 자동 적용
- 기존 데이터 이관 전에는 서버를 정지하고 두 DB를 함께 백업합니다.

## 모듈

| 파일 | 책임 |
| --- | --- |
| `app/main.py` | FastAPI 수명 관리, 인증, 요청·응답 계약 |
| `app/agent/graph.py` | 부모 8개 노드, 하위 그래프 위임, interrupt와 재개 |
| `app/agent/state.py` | GraphState와 요청 실행 컨텍스트 |
| `app/agent/contracts.py` | 역할별 작업·결과의 ID, 버전, 참조 범위 |
| `app/agent/subgraphs.py` | 네 에이전트, 역할별 조회 도구, 구조화 결과 검증 |
| `app/agent/orchestration.py` | 가치·회고 준비의 병렬 분기와 결과 합류 |
| `app/agent/llm.py` | 역할별 스키마, 예시·Anthropic 공급자, 도구 선택과 캐시 |
| `app/agent/budget.py` | 요청당 호출·동시 실행·기한의 공유 예산 |
| `app/agent/safety.py` | 명시적 지원 요청, 부정·인용 문맥을 포함한 코드 규칙 |
| `app/guidance.py` | 한 번에 한 질문, 자유 입력 후보 확인, 제안 요청 복구 |
| `app/service.py` | 요청 journal, 승인 재개, 완료·회고·설정, 출력 조회·ACK |
| `app/store.py` | 업무 트랜잭션, 초안·승인·지원·알림·응답 저장 |
| `app/db.py` | SQLite 연결과 순차 마이그레이션 |

## 중요한 실행 규칙

- 시작은 앱이 안내하며 클리커는 승인된 계획의 완료를 보고합니다.
- 초안의 승인 대상은 `plan_id + plan_version`입니다. 수정한 초안은 다시 승인받습니다.
- 같은 요청 ID와 본문은 보관한 응답을 반환합니다. 다른 본문이면 409입니다. 지원 상태에서는 최신 지원 화면을 우선합니다.
- 중복 완료 보고는 기록과 성장을 한 번만 반영합니다.
- 명시적인 어려움은 쉬기·축소·변경 선택으로 이어집니다. 미응답은 결과로 기록하지 않습니다.
- 지원 전환은 계획 잠금을 기다리지 않고 저장합니다. 늦은 모델 결과는 안전·맥락 버전으로 검사합니다.
- 전문 에이전트는 독립 상태·전용 지침·읽기 도구·출력 스키마를 사용합니다. 저장·승인 권한은 코드에 있습니다.
- 에이전트는 입력 준비 → 추론 ↔ 조회 도구 → 결과 검증 순서로 실행합니다.
- 요청당 모델 호출은 6회, 작업당 2회, 동시 호출은 2개로 제한합니다.
- 전체 처리 기한은 35초이며, 개별 모델 호출은 최대 14초입니다.
- 사용자 조건 확인은 일반 요청으로 이어가며, LangGraph interrupt는 계획 승인에만 사용합니다.

## 추가 API

기존 요청·응답 스키마의 필드, enum, 범위는 유지했습니다.
다음 4개 경로를 추가하고 OpenAPI와 앱 타입을 함께 생성했습니다.

| API | 역할 |
| --- | --- |
| `GET /api/guidance` | 현재 질문과 선택지 조회 |
| `POST /api/guidance/answers` | 질문 ID·action·값 전달, 후보 조건 확인 |
| `GET /api/effects` | 현재 안전 상태에 맞는 대기 출력 조회 |
| `POST /api/effects/{effect_id}/ack` | 앱·기기 출력 실행 확인 |

입력·승인·출력의 개발 경로는 [서버 개발 안내](../docs/development/langgraph-workspace.md)에 정리했습니다.
현재 GUI의 활동·승인·완료 경로는 기존 API를 사용합니다.
기기 출력 소비자는 effect ID를 로컬에 보관해 재전달을 구분하고, 최신 지원 상태를 우선 적용합니다.
실제 BLE 전송은 앱 실행기가 담당합니다.

## 검증

```bash
uv run ruff check app tests scripts
uv run ruff format --check app tests scripts
uv run pytest -q
uv run python -m scripts.export_openapi --check
```

저장소 루트에서는 앱 계약을 생성하고 기존 화면과 서버를 함께 검사합니다.

```bash
npm --prefix tools/contracts run generate
npm --prefix mobile run typecheck
npm --prefix mobile run lint
npm --prefix mobile run test:e2e -- journey.spec.ts
```

주요 수정 위치와 검증 절차는 [서버 개발 안내](../docs/development/langgraph-workspace.md)에 정리했습니다.
실제 외부 모델과 물리 BLE 장치를 사용하는 검증은 해당 계정·기기 환경에서 수행합니다.

## 프론트엔드 연동 개정

DB v4 마이그레이션은 시작 시 자동 적용합니다.
[하루 루프·오프라인 입력·effects 개발 안내](../docs/development/langgraph-workspace.md)을 참고합니다.
재전송은 원 처리 결과와 최신 SessionView를 반환합니다.
