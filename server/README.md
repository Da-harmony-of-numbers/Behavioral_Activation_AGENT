# Common server

기존 LangGraph 워크플로우 구현은 제거했습니다.
FastAPI, SQLite 업무 저장소와 프론트엔드 API 계약은 유지합니다.

## 실행

```sh
cp .env.example .env
uv sync --frozen
uv run uvicorn app.main:app --reload --port 8000
```

## 현재 기능

- 세션 생성·조회·삭제, 사용자 설정과 데이터 조회.
- 체크인·평가·기록, 기존 승인 활동의 완료 보고와 중복 처리.
- 클리커 교감·도움 요청, 지원 화면 전환, effects와 ACK.
- 선택형 조건 입력 폼.

계획 생성·수정·승인·대화·회고·주간 요약과 자유문장 조건 추출은
`503 / WORKFLOW_UNAVAILABLE`을 반환합니다.
기존 프론트엔드의 예시 모드는 유지됩니다. API 모드의 해당 기능은 새 워크플로우 연결 후 사용합니다.

LangGraph, LangChain 모델 공급자와 체크포인터를 초기화하지 않습니다.
기존 DB와 마이그레이션은 보존합니다. 로컬 checkpoints.db 파일은 이 변경에서 삭제하지 않습니다.
SessionView의 mode 필드는 계약 호환을 위해 demo 값을 유지하며 모델 실행을 뜻하지 않습니다.

## 검사

```sh
uv run ruff check app tests scripts
uv run ruff format --check app tests scripts
uv run pytest -q
uv run python -m scripts.export_openapi --check
```

이전 설계 문서·다이어그램은 참고 자료로 보존하며 현재 실행 구현을 나타내지 않습니다.

개발 브랜치의 지원 복귀 API는 입력 검사와 기존 지원 상태 정리를 서버 코드로 유지합니다.
복귀 입력은 기록하며, 제거된 대화 에이전트를 호출하지 않습니다.
