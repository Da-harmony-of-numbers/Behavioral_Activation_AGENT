# 행동활성화 통합 워크플로우(`Main Workflow`) 설계 및 연동

웹(`web/`)과 모바일(`mobile/`)의 모든 목표, 습관, 회고 요청은 인증된 세션 위에서 단일 통합 **`Main Workflow`**(순수 3코어 노드 / 8엣지 / 2대 임상 에이전트 서브그래프)로 처리됩니다. 승인된 계획의 버전 및 일정 충돌 확인 후 DB 저장, 비충돌 시간 배치, 보상 지급, 위기 지원 보류는 서버 코드가 담당합니다.

## 호출 흐름

1. 클라이언트는 가치, 실행 선호, 일상 장면 또는 과업, 에너지 수준을 `/api/goals/start`로 보냅니다.
2. `GoalRequests` 파이프라인은 세션 소유권, 지원 보류 상태, 요청 ID 지문(멱등성)을 선검증합니다.
3. `Main Workflow`는 `START`의 결정론적 조건 분기(`route_intent`)로 요청 의도에 따라 즉시 **`ActionShapingNode`**(`shape`) 또는 **`ReflectionNode`**(`reflect`)로 진입합니다(PHQ-9 설문 게이트 없음).
4. **`ActionShapingNode`**(`ActionShapingLLM → AllocateAndValidateMVA`)는 **Action Shaping Agent**를 통해 가치 기반 단일 행동 또는 다단계 최소 시작 행동(`is_mva`: 5분 이하, 마찰도 2 이하)을 생성하고 Python `allocate()`로 일정 충돌과 MVA 제약을 검증한 뒤 초안 버전을 저장합니다.
5. **`ProposalConfirmNode`**는 사용자 승인 대기(`interrupt`)와 초안 버전 및 일정 충돌 검사 후 DB 저장을 단일 노드에서 처리합니다. 첫 제안 카드나 회고에서 이미 확인된 선택(`approve` / `confirm=true`)은 중복 승인 카드 없이 바로 저장합니다.
6. **`ReflectionNode`**(`ReadHabitContext → BarrierReflectionLLM → ReviewInterrupt`)는 **Barrier & Reflection Agent**와 전용 무인자 클로저 도구 `@tool get_habit_history`로 질문 즉답, 완료 회고, 미실천 날의 최대 3턴 장벽 대화(`reply` 루프)를 수행하고 필요 시 `ActionShapingNode`로 축소 재설계 핸드오프(`replan`)를 전달합니다.
7. 클라이언트는 `thread_id`, `interrupt_id`, 초안 `draft_id` 및 `version`을 유지해 `/api/goals/resume`으로 응답하며, 단계 완료 입력(`/api/goals/complete`)은 완료 기록 및 시대 성장 보상으로 확정됩니다.

## 보존 코드 및 3중 SQLite 저장 경계

| 기반 요소 | 연결 방식 |
|---|---|
| FastAPI Bearer 세션 | 인증된 `session_id`만 `Runtime[Context]`의 `user`로 주입 |
| `SessionView` 스냅샷 | `goal_workspace` 필드로 실행 상태, 인터럽트, 계획, 시대 진행도(`earth`) 일괄 반환 |
| 멱등성 파이프라인 | `AppRequests`(`app.db`)와 `GoalRequests`(`goals.db`)가 동일 요청 재전송에 `replayed: True` 보장 |
| `AsyncSqliteSaver` | `goal-checkpoints.db`에서 서버 재시작 후에도 동일한 승인/회고 대기 지점 복원 |
| `effects` 및 ACK | 단계 완료 후 안정된 effect ID로 출력 큐 및 ACK 경로 연결 |
| 지원 우선 제어 | 명시적 도움 요청(`kind="help"`) 또는 `BA_CARE_CHECKS=true` 환경의 위기 표현 감지 시 지원 epoch를 올려 이전 실행을 만료 |

`app.db`는 인증, 지원 상태, 공통 출력의 권위 저장소이고, `goals.db`는 습관, 계획, 완료, 회고, 시대 여정의 업무 저장소이며, `goal-checkpoints.db`는 LangGraph 중단 지점을 보관합니다. 모델 추론이나 사용자 대기(`interrupt`) 동안에는 업무 DB 트랜잭션을 열어 두지 않습니다.

## 입력 및 재개 계약

- 같은 `request_id`에 다른 페이로드가 오면 `409 Conflict`를 반환합니다.
- 초안 승인에는 `draft_id`와 `version`, 모든 재개에는 `interrupt_id`가 필요하며 오래된 인터럽트 재전송은 `STALE_INTERRUPT`로 차단합니다.
- 완료(`/api/goals/complete`)에는 `plan_id`, `version`, `step_id`, `occurred_at`을 사용하며 선행 단계 미완료, 타인 계획, 만료 버전은 충돌로 거부합니다.

## 참고

- [순수 3노드 통합 그래프](../../server/app/domains/workflow/engine/main_graph.py) / [2대 임상 에이전트](../../server/app/domains/workflow/engine/agents.py)
- [최소 BA 워크플로우 설계 명세](minimal-ba-workflow-design.md)
- [Action Shaping Agent 페르소나](action-shaping-agent-persona.md) / [Barrier & Reflection Agent 페르소나](reflection-agent-persona.md)
- [웹 클라이언트](../../web/src/features/quest/quest-stage.tsx) / [모바일 클라이언트](../../mobile/src/components/GoalWorkspace.tsx)
- [공식 Graph API 다이어그램](../../diagrams/native/main-workflow.png)
