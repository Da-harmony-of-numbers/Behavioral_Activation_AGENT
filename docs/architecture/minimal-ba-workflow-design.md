# Minimal Behavioral Activation Workflow 설계 명세 (4 Nodes / 2 Clinical Agents)

## 1. 설계 목적 및 핵심 변경 요약

기능 확장 과정에서 누적된 16개 노드(부모 13노드 + 서브그래프 3노드), 49개 전이, 3개 에이전트 구조를 행동활성화(Behavioral Activation, Dimidjian et al., 2011; Lejuez et al., 2011 BATD-R)의 임상적 본질과 실제 게임형 웹 프론트엔드 UX에 맞춰 **4개 핵심 노드, 13개 최상위 전이, 2대 임상 역할 에이전트 서브그래프**로 단순화했다.

| 구분 | 리팩터링 전 (16 Nodes / 3 Agents) | 리팩터링 후 (4 Nodes / 2 Clinical Agents) |
| --- | --- | --- |
| **최상위 그래프** | 13개 부모 노드 + `DetailedPlanSubgraph`(3노드) | `EntryGateNode`, `ActionShapingNode`, `ProposalConfirmNode`, `ReflectionNode` **4개 노드** |
| **에이전트 역할** | `Habit Agent`, `Schedule Agent`, `Step Builder Agent` | **[Action Shaping Agent](action-shaping-agent-persona.md)** + **[Barrier & Reflection Agent](reflection-agent-persona.md)** |
| **시간 배정 방식** | 파이썬 슬롯 계산 후 `Schedule Agent` LLM이 인덱스 재선택 | `ActionShapingNode` 내 `AllocateAndValidateMVA`가 결정론적 Python `allocate()`로 즉시 배정 (시간 변경 시 추가 LLM 호출 0회) |
| **사용자 승인 마찰** | 첫 목표(`first_action → plan_approval`) 및 회고 후 재계획 시 2단계 연속 승인 | 단일 확인 시 즉시 원자적 커밋(`ProposalConfirmNode` `preconfirmed`), 축소/재설계 위임 시에만 재승인 |

---

## 2. 공식 LangGraph Graph API 토폴로지

`server`에서 `uv run python -m scripts.export_goal_graphs`로 실제 컴파일된 `Main Workflow`에서 추출한 공식 Graph API 다이어그램이다.

- 최상위 노드 그래프 (`get_graph(xray=False)`): `diagrams/native/main-workflow.mmd`, `diagrams/native/main-workflow.png`
- 멀티 에이전트 서브그래프 X-Ray (`get_graph(xray=True)`): `diagrams/native/main-workflow-xray.mmd`, `diagrams/native/main-workflow-xray.png`

---

## 3. 4대 핵심 노드 및 시나리오 동작 명세

1. **`EntryGateNode` (진입 안전 및 준비도 라우터)**
   - 위기 신호 감지 시 에이전트를 호출하지 않고 즉시 `SUPPORT`로 전환한다.
   - `care_checks` 활성화 시 미완료 PHQ-9 및 현재 안전 확인(`conditions`)을 수행하고, 당일 확정 미션 존재 여부를 확인한 뒤 `shape` 또는 `reflect`로 분기한다.
2. **`ActionShapingNode` (`ActionShapingLLM → AllocateAndValidateMVA`)**
   - **Action Shaping Agent**가 가치, 실행 선호, 일상 계기(`cue`), 저에너지 상한(5분 이하)을 반영해 단일 행동 또는 다단계 최소 시작 행동(`is_mva`: 5분 이하, 마찰도 2 이하)을 생성한다.
   - 직후 `AllocateAndValidateMVA`가 비충돌 시간 배정 및 MVA 제약을 결정론적으로 검증하고 버전 초안을 저장한다.
3. **`ProposalConfirmNode` (단일 HITL 승인 및 원자적 커밋)**
   - 제안 승인(`approve`) 시 별도 커밋 노드 없이 동일 노드에서 `calendar_revision`과 날짜 중복을 검증해 확정 저장한다.
   - 부담스러울 때 `shrink` / `shrink_step` / `minimum`, 시간 조정 시 `reschedule`로 `ActionShapingNode`에 재진입한다.
4. **`ReflectionNode` (`ReadHabitContext → BarrierReflectionLLM → ReviewInterrupt`)**
   - **Barrier & Reflection Agent**가 전용 무인자 클로저 도구 `@tool get_habit_history`로 최근 14일 이력을 조회해 질문 즉답(`REPLIED`), 완료 회고, 미실천 날의 최대 3턴 장벽 대화(`reply` 루프)를 수행한다.
   - 회고에서 사용자가 다음 행동을 직접 확정한 경우 즉시 커밋 경로로 넘기고, 더 작은 첫 동작 추천(`auto_shrink`)을 요청하면 `ActionShapingNode`로 멀티 에이전트 핸드오프가 이루어진다.
