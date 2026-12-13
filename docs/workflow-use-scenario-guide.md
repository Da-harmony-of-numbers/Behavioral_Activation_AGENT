# Activator LangGraph 워크플로우 노드별 가이드 및 Use-Scenario 1:1 매칭

> 행동활성화(Behavioral Activation) 핵심 순환 구조를 **3개 상위 `StateGraph` 노드 + 2개 임상 `Subgraph`**와 **실제 구동 소프트웨어 화면**에 1:1로 매칭한 시각 요약 문서입니다.

---

## 01. 전체 워크플로우 구조 및 사용자 시나리오 1:1 매핑

- **핵심 역할**: 행동활성화(BA) 핵심 순환 고리인 「행동 구체화 → 단일 승인 확정 → 미실천 장벽 회고」를 3개 상위 StateGraph 노드와 2개 임상 Subgraph로 구성한다.

![Main Workflow — 상위 3노드 StateGraph 및 8개 조건부 전이 (프론트엔드 GUI 테마)](assets/workflow-guide/full_01_bilingual.png)

| 시나리오 단계 | 소프트웨어 화면 (Route / UI) | LangGraph 노드 / Subgraph | 인터럽트 및 전이 키 |
| --- | --- | --- | --- |
| 0-A. 가치 온보딩 및 시작 | /start (ProfileFlow → IdleStage) | START → route_intent(state) | intent="HABIT" → "shape" |
| 0-B. 위기 감지 및 도움 연결 | /support (SupportCard, 109 안내) | 외부 파이프라인 safety_guard() | "support" → enter_support() |
| 1. 첫 행동 + 계기 제안 | /start (ProposalStage, 직접 쓰기) | ActionShapingNode (Subgraph) | interrupt("first_action") → "confirm" |
| 2. 단일 승인 및 오늘 실천 | /today (ActiveStage) + 3D 세계 홈 | ProposalConfirmNode (Node) | "approve" → goals.db 커밋 ("end") |
| 3. 미실천 장벽 탐색 회고 | /today (MissedReport → MissedReview) | ReflectionNode (Subgraph) | interrupt("review", <=3턴) → "replan" |
| 4. 장벽 반영 자동 축소 | /today (ApprovalStage, 1분 첫 동작) | ReflectionNode → ActionShapingNode | auto_shrink=True → "confirm" |

- 불필요한 진입 장벽 제거: PHQ-9 우울 선별 문진 및 사전 반복 일상 질문을 없애고 온보딩 직후 첫 행동을 제안한다.
- 역할 분리: 임상 에이전트(LLM)는 행동 축소와 공감 질문만 담당하고, 마찰 상한 검증과 일정 배치(allocate) 및 DB 커밋은 결정론적 Python 코드가 수행한다.

---

## 02. Stage 0 — 진입 전 안전 가드 및 START 의도 분기 (route_intent)

- **핵심 역할**: 그래프 외부 요청 파이프라인에서 위기 신호를 선제 차단하고, 정상 요청은 START 조건부 간선(route_intent)이 목적에 맞는 서브그래프로 즉시 분기한다.

| 워크플로우 노드 캡처 | 대응 소프트웨어 화면 캡처 |
| :---: | :---: |
| ![워크플로우: START → route_intent(state)](assets/workflow-guide/wf_00_entry_router.png)<br/><sub>워크플로우: START → route_intent(state)</sub> | ![실제 화면: 첫 목표 정하기 (행동 추천받기 클릭)](assets/workflow-guide/00c_start_route_intent.png)<br/><sub>실제 화면: 첫 목표 정하기 (행동 추천받기 클릭)</sub> |

| 워크플로우 노드 캡처 | 대응 소프트웨어 화면 캡처 |
| :---: | :---: |
| ![워크플로우: safety_guard() → enter_support()](assets/workflow-guide/wf_00b_safety_guard.png)<br/><sub>워크플로우: safety_guard() → enter_support()</sub> | ![실제 화면: /support 109 위기 상담 안내 카드](assets/workflow-guide/00b_external_support_109.png)<br/><sub>실제 화면: /support 109 위기 상담 안내 카드</sub> |

| 구분 | 사용자 행동 (Use-Scenario) | 런타임 / 그래프 동작 | 출력 상태 및 분기 |
| --- | --- | --- | --- |
| 온보딩 완료 | 영역(사람과의 관계) + 가치(고마운 마음 표현) + 방식(짧은 글) 저장 | app.db 프로필 저장 (그래프 호출 없음) | IdleStage 진입 |
| 행동 생성 진입 | 「행동 추천받기」 또는 「이 행동 확인하기」 클릭 | route_intent(state) 실행 | "shape" → ActionShapingNode |
| 회고 대화 진입 | /today 에서 「잘 안 됐어요」 사유 제출 | route_intent(state) 실행 | "reflect" → ReflectionNode |
| 위기/도움 전환 | 입력 텍스트 위기 신호 감지 또는 도움 요청 | safety.py → enter_support() (그래프 미실행) | Support Hold (/support, 109) |

---

## 03. Node 1 — ActionShapingNode (행동 구체화 및 단계 세분화 Subgraph)

- **핵심 역할**: 추상적 가치를 오늘 당장 실행 가능한 최소 행동(MVA)으로 구체화하고, 내부 코드 검증 노드가 시간 상한과 마찰 점수를 통과할 때까지 평가 루프를 돈다.

| 워크플로우 노드 캡처 | 대응 소프트웨어 화면 캡처 |
| :---: | :---: |
| ![워크플로우: Subgraph ActionShapingNode 내부 루프](assets/workflow-guide/wf_01_action_shaping.png)<br/><sub>워크플로우: Subgraph ActionShapingNode 내부 루프</sub> | ![실제 화면: ProposalStage (행동 제안 + 계기 직접 쓰기)](assets/workflow-guide/01_action_shaping_proposal.png)<br/><sub>실제 화면: ProposalStage (행동 제안 + 계기 직접 쓰기)</sub> |

- **1-1. ActionShapingLLM (Agent 1)**: 가치, 편한 방식, 실천 계기(cue), 이전 미실천 장벽(barrier)을 입력받아 관찰 가능한 최소 행동(MVA) 또는 다단계 하위 과업을 생성한다.
- **1-2. AllocateAndValidateMVA (Code)**: 첫 행동 시간 상한, 마찰 점수(friction_score <= 2), 가용 시간대 배치(allocate)를 코드로 검증한다. 미충족 시 "retry"로 즉시 재생성한다.

| 시나리오 항목 | 실제 캡처 시나리오 값 (도현) | 매핑된 ActionState / 스키마 | 다음 전이 |
| --- | --- | --- | --- |
| 선택 가치 / 목표 | 고마운 마음을 표현하고 싶어요 → 가까운 사람과 마음 나누기 | habit_entry.value / PracticeAction.goal | ActionShapingLLM 입력 |
| 제안된 최소 행동 | 고마웠던 사람 한 명에게 문자 한 줄 보내기 (약 5분) | interrupt(kind="first_action") | ProposalStage 렌더링 |
| 실천 계기 (Cue) | 「직접 쓰기」 → 저녁 식사 후 물 한 모금 마신 뒤 | PracticeAction.cue (추천 칩 + 직접 입력) | 단일 클릭 시 preconfirmed=True |
| 검증 완료 초안 | 5분 단일 스텝 초안 버전 v1 생성 | AllocateAndValidateMVA → draft 저장 | "confirm" → ProposalConfirmNode |

---

## 04. Node 2 — ProposalConfirmNode (단일 승인 및 원자적 확정 Node)

- **핵심 역할**: 검증된 초안을 단일 클릭으로 확정(goals.db 원자적 저장)하거나, 사용자 요청에 따라 행동 축소, 단계 분할, 시간 변경, 휴식으로 분기하는 단일 HITL 관문이다.

| 워크플로우 노드 캡처 | 대응 소프트웨어 화면 캡처 |
| :---: | :---: |
| ![워크플로우: ProposalConfirmNode 및 revise / end 분기](assets/workflow-guide/wf_02_proposal_confirm.png)<br/><sub>워크플로우: ProposalConfirmNode 및 revise / end 분기</sub> | ![실제 화면: /today 확정된 오늘의 실천 및 3D 석기 시대 세계](assets/workflow-guide/02_proposal_confirm_active.png)<br/><sub>실제 화면: /today 확정된 오늘의 실천 및 3D 석기 시대 세계</sub> |

- **2-1. 원클릭 확정 (preconfirmed=True)**: ProposalStage에서 행동과 계기를 이미 확인하고 승인한 경우, 중복 인터럽트를 띄우지 않고 즉시 goals.db 트랜잭션 커밋을 수행한다.
- **2-2. 낙관적 버전 검증 및 3D 세계 연동**: draft_id + version 일치 여부와 캘린더 변경(CALENDAR_CHANGED)을 검사해 커밋하며, 이후 완료 시 2n+1 규칙으로 13시대 세계가 진화한다.

| 사용자 선택 (UI 버튼) | Command(resume=...) 액션 | ProposalConfirmNode 처리 | 전이 키 및 결과 |
| --- | --- | --- | --- |
| 이 계획으로 정하기 (첫 화면) | preconfirmed=True 자동 통과 | 중복 질문 없이 즉시 ctx.records.commit() 실행 | "end" → ActiveStage (/today) |
| 이 계획으로 정하기 (재조정 화면) | action="approve" | draft_id 및 version 대조 후 goals.db 트랜잭션 커밋 | "end" (CONFIRMED) |
| 더 작게 / 단계 나누기 / 시간 변경 | "shrink" | "detail" | "reschedule" | state.barrier 에 조정 조건 기록 후 재구체화 요청 | "revise" → ActionShapingNode |
| 오늘은 쉬기 / 취소 | "rest" | "cancel" | 죄책감 유발 없이 휴식 상태 반환 | "end" (RESTING / CANCELLED) |
| 해봤어요 (확정 후 완료 클릭) | POST /api/goals/.../complete | 실천 완료 기록 + 2n+1 누적 달성 시 13시대 진화 및 동료 합류 | 세계 진화 및 다음 실천 준비 |

---

## 05. Node 3 — ReflectionNode (장벽 탐색 회고 Subgraph) 및 자동 축소 순환

- **핵심 역할**: 미실천을 실패가 아닌 장벽 데이터로 다룬다. 최대 3턴의 판단 없는 대화로 방해 요인을 파악한 뒤 "replan" 전이로 1분짜리 첫 동작 초안을 다시 빚어낸다.

| 워크플로우 노드 캡처 | 대응 소프트웨어 화면 캡처 |
| :---: | :---: |
| ![워크플로우: Subgraph ReflectionNode 및 replan 전이](assets/workflow-guide/wf_03_reflection.png)<br/><sub>워크플로우: Subgraph ReflectionNode 및 replan 전이</sub> | ![실제 화면: MissedReviewStage (공감 응답 + 더 작게 추천)](assets/workflow-guide/03b_reflection_dialogue.png)<br/><sub>실제 화면: MissedReviewStage (공감 응답 + 더 작게 추천)</sub> |

| 워크플로우 노드 캡처 | 대응 소프트웨어 화면 캡처 |
| :---: | :---: |
| ![진입 화면: 「잘 안 됐어요」 → 「너무 크게 느껴졌어요」](assets/workflow-guide/03a_reflection_missed_report.png)<br/><sub>진입 화면: 「잘 안 됐어요」 → 「너무 크게 느껴졌어요」</sub> | ![순환 결과: 「replan」 → 1분 첫 동작으로 자동 축소된 새 초안](assets/workflow-guide/01b_replan_auto_shrink.png)<br/><sub>순환 결과: 「replan」 → 1분 첫 동작으로 자동 축소된 새 초안</sub> |

| 순환 단계 | 실제 화면 및 사용자/에이전트 발화 | 실행 노드 및 도구 | 전이 경로 |
| --- | --- | --- | --- |
| 1. 미실천 보고 | 「잘 안 됐어요」 → 「너무 크게 느껴졌어요」 → 「이야기하기」 | ReadHabitContext (맥락 로드) | "llm" → BarrierReflectionLLM |
| 2. 장벽 공감 및 추천 | 조력자: 「시작하기에 조금 컸던 것 같아요. 첫 동작만 남겨 볼까요?」 | BarrierReflectionLLM (@tool 14일 이력 조회) | "ask" → ReviewInterrupt |
| 3. 추가 대화 (선택) | 「더 하고 싶은 말이 있나요?」 입력 (REVIEW_TURNS <= 3턴 제한) | ReviewInterrupt (action="reply") | "reply" → ReadHabitContext |
| 4. 자동 축소 재설계 | 「더 작게 다시 하기 (추천)」 → 「더 작은 첫 동작 추천받기」 클릭 | ReviewInterrupt (action="replan", auto_shrink) | "replan" → ActionShapingNode |
| 5. 1분 첫 동작 제안 | 「‘가까운 사람과 마음을 나누는 기회 만들기’의 첫 동작 한 가지 적기 (1분)」 | ActionShapingNode → ProposalConfirmNode | ApprovalStage ("이 계획으로 정하기") |
