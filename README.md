# Behavioral Activation · Goal & Schedule

사용자가 가치와 일상에 맞는 습관을 고르고, 오늘 할 행동을 일정에 넣는 앱입니다. 사용자가 승인한 단계를 완료하면 서버가 점수와 수집품을 기록합니다.

| 위치 | 역할 |
|---|---|
| `mobile/` | Expo 앱, 프로필·목표·미션 입력, 승인·완료·회고, 오프라인 큐 |
| `server/app/` | FastAPI, 인증, 공통 세션, 지원, effects/ACK, 그래프 어댑터 |
| `server/goal_workflow/` | 오늘의 미션용 9개 노드(Habit Agent·Schedule Agent), 다단계 과업 계획용 14개 노드 |
| `diagrams/` | 기존 3종 그림, 실제 코드 이름 병기본, Graph API native 그림 |

- [기술 스택 · 프로필, 퀘스트, 보상](docs/tech-stack.md)
- [첫 세계 제작 계획 · 불빛이 연결된 도시](docs/architecture/first-world-gameplay.md)
- [오늘의 미션 워크플로우](diagrams/native/habit-workflow.mmd)
- [서버 실행](server/README.md)
- [프론트 실행](mobile/README.md)
- [과업 계획 경로와 API 계약](docs/architecture/goal-workflow-integration.md)
- [다이어그램 목록](diagrams/README.md)
- [검수·적용 결과](docs/review/20261120-integration-verification.md)

기본 서버는 `DemoRoles`로 실행하며 실제 LLM을 호출하지 않습니다.
실제 모델 어댑터 `LangChainRoles`는 같은 역할 출력 계약을 사용합니다.
기존 예시 화면은 공통 UI·복원 동작 검토용으로 유지합니다.
API 모드의 홈은 새 목표·일정 화면으로 연결됩니다.
