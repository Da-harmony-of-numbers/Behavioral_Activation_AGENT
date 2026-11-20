# Behavioral Activation · Goal & Schedule

목표를 과업·단계·일정으로 구체화하고, 사용자 승인 후 실행을 기록하는 앱입니다.

| 위치 | 역할 |
|---|---|
| `mobile/` | Expo GUI, 입력 초안·영속 큐·복원, 목표/일정 API 연결 |
| `server/app/` | FastAPI, 인증, 공통 세션, 지원, effects/ACK, 그래프 어댑터 |
| `server/goal_workflow/` | LangGraph 14개 노드, 네 역할, 병렬 준비, 승인·재개 |
| `diagrams/` | 기존 3종 그림, 실제 코드 이름 병기본, Graph API native 그림 |

- [서버 실행](server/README.md)
- [프론트 실행](mobile/README.md)
- [통합 구조와 계약](docs/architecture/goal-workflow-integration.md)
- [다이어그램 목록](diagrams/README.md)
- [검수·적용 결과](docs/review/20261120-integration-verification.md)

기본 서버는 `DemoRoles`로 실행하며 실제 LLM을 호출하지 않습니다.
실제 모델 어댑터 `LangChainRoles`는 같은 역할 출력 계약을 사용합니다.
기존 예시 화면은 공통 UI·복원 동작 검토용으로 유지합니다.
API 모드의 홈은 새 목표·일정 화면으로 연결됩니다.
