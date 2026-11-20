# Goal & Schedule LangGraph Prototype

목표·일정 관리로 변경된 제품 설계를 실행하는 독립 Python 패키지입니다.
서버와 앱 통합은 app/goal_service.py에서 담당하며, 이 예제는 그래프만 실행합니다.

## 실행

Python 3.12와 uv를 사용합니다.

```sh
uv sync --frozen
uv run python -m examples.goal_workflow.demo
uv run pytest -q
uv run ruff check .
uv run ruff format --check .
uv run python -m scripts.export_goal_graphs
```

`demo.py`는 합성 입력과 `DemoRoles`로 실행합니다. API 키가 필요하지 않습니다.
임시 SQLite 파일에 초안을 저장하고, 명시적 승인 후 완료와 보상을 처리합니다.

## 구성

| 파일 | 역할 |
|---|---|
| `goal_workflow/graph.py` | 14개 노드, 조건 분기, 병렬 준비, 승인·재개 |
| `goal_workflow/models.py` | 요청·목표·과업·시간·역할 출력의 검증 |
| `goal_workflow/providers.py` | 데모 역할 공급자와 실제 모델 연결 어댑터 |
| `goal_workflow/store.py` | SQLite 계획·일정·완료·보상·요청 중복 처리 |
| `tests/test_goal_workflow.py` | 정상 흐름, 변경, 중복, 복원, 충돌 검사 |
| `scripts/export_goal_graphs.py` | 실제 Graph API의 노드·엣지 추출 |
| `../diagrams/native/` | 컴파일한 그래프에서 추출한 Mermaid와 JSON |

## 연결 방법

호스트 서버는 인증된 사용자 ID, SQLite 저장소, `AsyncSqliteSaver`, 역할 공급자와
입력 안전 정책을 `GoalWorkflow`에 주입합니다.
`start()`는 새 요청을 시작하고 `resume()`는 사용자 선택으로 같은 thread를 재개합니다.
`view()`는 처리 결과 또는 현재 확인 요청을 반환합니다.

실제 모델은 설정된 LangChain 채팅 모델을 `LangChainRoles(model)`에 전달합니다.
네 역할은 동일한 모델을 사용할 수 있습니다. 역할별 입력과 출력 스키마는 분리합니다.
외부 모델의 실제 호출은 키를 사용하는 통합 검사 단계에서 확인합니다.
이번 자동 검사는 결정론적 역할 공급자를 사용합니다.

서버가 소유한 사용자 ID를 전달하고, 승인 입력에는 표시한 `draft_id`와 `version`을 유지합니다.
완료 보고는 `store.complete()`로 처리합니다. 계획 ID·버전·단계 ID·입력 시각을 함께 전달합니다.
재전송은 같은 `event_id`를 사용하고, `replayed=True` 응답의 보상 효과를 다시 실행하지 않습니다.

## 데이터와 실행 규칙

- `app.db`는 계획, 일정, 완료, 보상, 역할 결과 캐시와 회고를 저장합니다.
- `checkpoints.db`는 그래프 진행 위치와 사용자 선택 대기를 저장합니다.
- `general`은 중요도, `rush`는 마감 시각을 우선합니다. 과업 의존성이 먼저 적용됩니다.
- 배치는 순차 탐색 방식입니다. 현재 순서로 배치가 어려우면 조건 재확인을 요청합니다.
- 일정 조회 실패는 빈 일정으로 취급하지 않습니다. `calendar_known=False`로 전달합니다.
- 한 요청에서 계획 생성과 조건 변경은 합계 4회까지 진행합니다.
- 모델의 시간 초과·출력 검증 실패는 총 2회 시도합니다. 그 뒤 오류를 호출자에게 반환합니다.
- 모델 호출과 사용자 대기 동안 업무 DB 트랜잭션을 유지하지 않습니다.
- 역할 결과는 검증 후 캐시합니다. 재개 시 저장된 결과를 재사용합니다.
- 실행 환경은 단일 서버 프로세스입니다. 같은 thread의 호출은 프로세스 내에서 직렬화합니다.

## 완료·보상

사용자·원본 과업·회차를 보상 단위로 사용합니다.
초기 정책은 단계에 배분하는 80점과 마지막 완료 보너스 20점입니다.
단계별 배분은 뒤 단계로 갈수록 증가하며 원본 과업의 총 지급액은 100점 이내입니다.
전체 과업 완료 시 세 장식 ID 중 하나를 한 번 추첨하고 결과를 저장합니다.
점수와 장식 ID는 땅파기 또는 우주 테마의 화면 자산에 연결할 수 있습니다.
수치와 장식 목록은 시제품 기본값입니다.

## 앱·기기 연동 경계

호스트가 프로필, 월·주·일 목표, 미완료 과업과 가용 시간을 요청에 채웁니다.
실제 외부 캘린더 조회, BLE, 알림 실행과 새 화면 연결은 어댑터에서 담당합니다.
클리커 완료 입력은 입력 당시 선택한 승인 단계에 연결합니다.
기존 서버에 도입할 때 기존 API와 이 패키지 사이에 변환 계층을 추가합니다.

`enter_support()`는 서버 코드입니다. 이번 패키지는 지원 상태 전환을 저장합니다.
지원 안내 화면과 출력 정지는 호스트가 담당합니다.
`resume_support()`는 화면의 명시적 복귀 후 새 입력을 받는 호스트 흐름에서 호출합니다.
지원 상태는 진행 제어용 상태이며 사용자의 위험도를 장기 판정하는 점수가 아닙니다.

## 검증 환경

Python 3.12.13 / LangGraph 1.2.20 / SQLite checkpointer 3.1.3 /
LangChain Core 1.8.3 / Pydantic 2.14.3.
직접 의존성과 개발 도구는 `pyproject.toml`, 전체 해석 결과는 `uv.lock`에 고정합니다.
