# Minimal Behavioral Activation Workflow 설계 명세 (3 Pure Core Nodes / 2 Clinical Agents)

## 1. 설계 목적 및 핵심 변경 요약

기능 확장 과정에서 누적된 16개 노드(부모 13노드 + 서브그래프 3노드), 49개 전이, 3개 에이전트, 그리고 PHQ-9 선별 게이트를 모두 걷어내고, 행동활성화(Behavioral Activation, Dimidjian et al., 2011; Lejuez et al., 2011 BATD-R)의 임상적 본질과 실제 게임형 웹 프론트엔드 UX에 맞춰 **순수 3개 핵심 노드, 8개 최상위 전이, 2대 임상 역할 에이전트 서브그래프**로 단순화했다.

| 구분 | 리팩터링 전 (16 Nodes / 3 Agents) | 리팩터링 후 (3 Pure Core Nodes / 2 Clinical Agents) |
| --- | --- | --- |
| **최상위 그래프** | 13개 부모 노드 + `DetailedPlanSubgraph`(3노드) | `ActionShapingNode`, `ProposalConfirmNode`, `ReflectionNode` **순수 3개 노드 (8개 전이)** |
| **진입 및 설문 제거** | `SafetyGuard → ReadinessCheck(PHQ-9) → StageRouter` 직렬 3단 게이트 | PHQ-9 및 `EntryGateNode` 완전 제거, `START` 조건부 엣지(`route_intent`)로 즉시 분기 (위기 감지는 HTTP 파이프라인이 그래프 외부에서 처리) |
| **에이전트 역할** | `Habit Agent`, `Schedule Agent`, `Step Builder Agent` | **[Action Shaping Agent](action-shaping-agent-persona.md)** + **[Barrier & Reflection Agent](reflection-agent-persona.md)** |
| **시간 배정 방식** | 파이썬 슬롯 계산 후 `Schedule Agent` LLM이 인덱스 재선택 | `ActionShapingNode` 내 `AllocateAndValidateMVA`가 결정론적 Python `allocate()`로 즉시 배정 (시간 변경 시 추가 LLM 호출 0회) |
| **사용자 승인 마찰** | 첫 목표(`first_action → plan_approval`) 및 회고 후 재계획 시 2단계 연속 승인 | 한 카드에서 확인 시 중복 질문 없이 즉시 계획 저장(`ProposalConfirmNode` `preconfirmed`), 축소 및 재설계 위임 시에만 재승인 |

---

## 2. 공식 LangGraph Graph API 토폴로지

`server`에서 `uv run python -m scripts.export_goal_graphs`로 실제 컴파일된 `Main Workflow`에서 추출한 공식 Graph API 다이어그램이다.

- 최상위 노드 그래프 (`get_graph(xray=False)` — 총 5정점 / 3개 실행 노드 / 8개 간선): `diagrams/native/main-workflow.mmd`, `diagrams/native/main-workflow.png`
- 멀티 에이전트 서브그래프 X-Ray (`get_graph(xray=True)` — 총 12정점 / 21개 간선): `diagrams/native/main-workflow-xray.mmd`, `diagrams/native/main-workflow-xray.png`

---

## 3. 순수 3대 핵심 노드 및 시나리오 동작 명세

0. **`START` 조건부 분기 (`route_intent`)**
   - 별도 진입 게이트 노드 없이 요청 의도(`HABIT_REVIEW`, `REVIEW`, `HABIT_CHAT`, `CHAT` vs `HABIT_SETUP`, `HABIT`, `PLAN`)에 따라 `ReflectionNode` 또는 `ActionShapingNode`로 즉시 진입한다.
1. **`ActionShapingNode` (`ActionShapingLLM → AllocateAndValidateMVA`)**
   - **Action Shaping Agent**가 가치, 실행 선호, 일상 계기(`cue`), 저에너지 상한(5분 이하), 회고에서 전달된 장벽 진단 맥락을 반영해 단일 행동 또는 다단계 최소 시작 행동(`is_mva`: 5분 이하, 마찰도 2 이하)을 생성한다.
   - 직후 `AllocateAndValidateMVA`가 비충돌 시간 배정 및 MVA 제약을 결정론적으로 검증하고 버전 초안을 저장한다.
2. **`ProposalConfirmNode` (사용자 승인 확인 및 계획 최종 저장)**
   - 제안 승인(`approve`) 시 별도 커밋 노드 없이 동일 노드에서 `calendar_revision`과 날짜 중복을 검증해 확정 저장한다.
   - 부담스러울 때 `shrink` / `shrink_step` / `minimum`, 시간 조정 시 `reschedule`로 `ActionShapingNode`에 재진입한다.
3. **`ReflectionNode` (`ReadHabitContext → BarrierReflectionLLM → ReviewInterrupt`)**
   - **Barrier & Reflection Agent**가 전용 무인자 클로저 도구 `@tool get_habit_history`로 최근 14일 이력을 조회해 질문 즉답(`REPLIED`), 완료 회고, 미실천 날의 최대 3턴 장벽 대화(`reply` 루프)를 수행한다.
   - 회고에서 사용자가 다음 행동을 직접 확정한 경우 즉시 커밋 경로(`ProposalConfirmNode` `preconfirmed`)로 넘기고, 더 작은 첫 동작 추천(`auto_shrink`)을 요청하면 `ActionShapingNode`로 멀티 에이전트 핸드오프가 이루어진다.
