# Activator 사용자 입력 설계, Use-Scenario(페르소나 및 효과), LangGraph 1:1 매칭 가이드

## 목차
1. **사용자 입력 설계 — 사전 카테고리화 vs 사용자 직접 입력**
2. **Use-Scenario**
   - 2-1. 사용자 페르소나 — 이 시스템은 어떤 사용자가 써야 할까?
   - 2-2. 사용하면서 어떤 효과를 얻는가?
   - 2-3. 대표 시나리오(`도현`) ↔ LangGraph 3노드 워크플로우 1:1 매칭 (노드 및 화면 캡처 포함)

---

## 1. 사용자 입력 설계 — 사전 카테고리화 vs 사용자 직접 입력

- **핵심 요지**: 기운이 없을 때 빈 입력창 앞에서 막막해지는 부담을 줄이려고 모든 단계에 「사전 카테고리 칩(한 번 눌러 선택)」을 기본으로 두고, 개인 상황에 맞게 바꾸고 싶은 지점마다 「직접 쓰기 / 내 말로 고치기」를 함께 열어 두었다.

| 도면 / 화면 캡처 1 | 도면 / 화면 캡처 2 |
| :---: | :---: |
| ![사전 카테고리 선택 후 내 말로 고치기 (ValueStep)](assets/workflow-guide/00_onboarding_value.png)<br/><sub>사전 카테고리 선택 후 내 말로 고치기 (ValueStep)</sub> | ![5개 추천 계기 칩 + 「직접 쓰기」 병행 (ProposalStage)](assets/workflow-guide/01_action_shaping_proposal.png)<br/><sub>5개 추천 계기 칩 + 「직접 쓰기」 병행 (ProposalStage)</sub> |

- **사전 카테고리화 (기본 제공 칩) 역할**: 기운이 낮은 날에도 글자를 칠 필요 없이 선택지 한 번만 눌러 넘어갈 수 있게 해 중도 이탈을 줄이고, 에이전트에 명확한 기준 정보를 전달한다.
- **사용자 직접 입력 (직접 쓰기 / 수정) 역할**: 정해진 보기에만 갇히지 않고 자신의 실제 생활 순간과 말투로 행동을 정하게 하며, 직접 적은 모든 문장은 그래프 진입 전 safety.py 안전 검사를 먼저 거친다.

| 입력 구간 (UI 단계) | 사전 카테고리화 (기본 제공 칩) | 사용자 직접 입력 / 자율 확장 | 연결 노드 및 처리 |
| --- | --- | --- | --- |
| 호칭 (BasicsStep) | 비워 두고 「건너뛰기」 버튼 제공 | 이름 또는 별명 자유 입력 (최대 12자) | app.db 프로필 저장 |
| 삶의 영역 (AreaStep) | BATD-R 5대 영역 (관계, 배움과 일, 여가, 몸과 마음, 일상) | 고정 5분류로 탐색 범위를 먼저 좁힘 | 온보딩 맥락 고정 |
| 소중한 가치 (ValueStep) | 영역별 3개 가치 예시 문장 칩 | 고른 문장 수정 또는 「내 말로 쓰기」 (행동 입력 시 후보 보관) | ActionShaping 입력 |
| 편한 방식 (Preference) | 영역별 3개 시작 방식 + 「아직 잘 모르겠어요」 | 「직접 쓰기」 + 최근 편했던 경험 메모(선택) | 행동 형태 개인화 |
| 목표 요청 (IdleStage) | 오늘의 기운(평소 / 낮아요) + 「추천받기」 | 최근 장면 메모(선택) 또는 「직접 정하기」 행동 입력 | START → "shape" |
| 행동 및 계기 (Proposal) | 에이전트 제안 MVA + 5개 계기 칩(아침, 점심, 귀가, 취침 전, 편한 때) | 행동 문구 직접 수정 + 계기 「직접 쓰기」(시작할 순간 입력) | ProposalConfirmNode |
| 미실천 회고 (Missed) | 6개 장벽 사유 칩(시간, 깜빡함, 기운 없음, 너무 큼 등) + 4개 조정 칩 | 「더 들려주고 싶은 말」 + 최대 3턴 단문 답장 + 축소 행동 수정 | Reflection → "replan" |

---

## 2. Use-Scenario — 사용자 페르소나 및 기대 효과

- **핵심 요지**: PHQ-9 문진 점수나 진단명으로 사용자를 분류하지 않고, 일상 속 「시작 막막함 → 회피 → 자책」 고리를 겪는 사용자를 대상으로 행동활성화(BA)의 작은 성공 순환을 만든다.

### 2-1. 사용자 페르소나 — 이 시스템은 어떤 사용자가 써야 할까?

- **페르소나 A (대표 시나리오: 도현) — 완벽주의와 에너지 저하로 시작이 막힌 사용자**: 마음속에 챙기고 싶은 가치(관계, 학업, 돌봄)는 있지만 '제대로 해야 한다'는 부담에 시작을 미루다 자책함. 빈 할 일 목록 대신 5분 이하 첫 행동 제안이 필요한 사용자.
- **페르소나 B — 과업 과부하로 할 일이 덩어리째 멈춘 사용자**: 해야 할 일의 크기가 너무 크게 느껴져 회피(누워 있기, 스마트폰)가 반복됨. 전체 계획표 대신 '기운이 낮아요' 모드와 1분 첫 동작 분리가 필요한 사용자.
- **페르소나 C — 연속 달성(Streak) 강박에 지쳐 이탈한 사용자**: 일반 습관 앱의 연속 일수 초기화와 실패 경고에 피로감을 느낌. 못 한 날 '쉬기'나 '더 작게'로 죄책감 없이 복귀하고 누적 성장만 남기는 환경이 필요한 사용자.

> **안전 경계 (Safety Boundary): 자해 또는 즉각적 위기 신호가 감지된 사용자는 자가 행동 과업 대상이 아니므로, 그래프 진입 전 safety_guard()가 즉시 /support(109 상담 연결) 화면으로 보호 전환한다.**

### 2-2. 사용하면서 어떤 효과를 얻는가? (시스템 설계 ↔ BA 임상 기제 ↔ 사용자 변화)

| 얻는 핵심 효과 | 행동활성화(BA) 임상 기제 | 구현된 소프트웨어 및 워크플로우 장치 | 사용자가 체감하는 변화 |
| --- | --- | --- | --- |
| 1. 시작 부담 완화 | 행동 선행 원리 (동기보다 작은 첫 동작을 먼저 시작) | 사전 카테고리 칩 + ActionShapingNode 부담 상한(5분 이하, friction <= 2) + 1분 첫 동작 축소 | 「마음먹어야 시작한다」에서 「일단 1분짜리 첫 동작만 해본다」로 전환 |
| 2. 자책 감소 및 빠른 복귀 | 회피 순환 차단 및 탓하지 않는 방해 요인 파악 | ReflectionNode 최대 3턴 장벽 대화 + 「더 작게 다시 하기」 및 「오늘은 쉬기」 | 못 한 날이 포기 사유가 아니라 「내게 맞는 크기를 찾는 단서」가 되어 다시 복귀 |
| 3. 가치와 연결된 성취감 | 가치 기반 긍정 강화 (내가 중요하게 여기는 삶과 행동 연결) | 5대 삶의 영역 가치에서 파생된 행동 + 본인이 고른 일상 계기(cue) 한 번에 확정 | 작은 행동 하나에도 「오늘 내가 소중히 여기는 것을 챙겼다」는 효능감 회복 |
| 4. 불이익 없는 꾸준한 동기 | 연속 실패 불이익 제거 및 누적 성취 시각화 | 연속 일수(Streak) 초기화 없이 누적 완료 횟수(2n+1)로만 진화하는 13시대 3D 세계와 동료 합류 | 쉬어가는 날이 있어도 쌓아 온 성장이 사라지지 않아 장기적인 생활 리듬으로 정착 |

---

## 2-3. 대표 시나리오(도현) ↔ 워크플로우 1:1 매칭 및 진입 분기

- **핵심 요지**: 페르소나 A(도현: 「고마운 마음을 표현하고 싶지만 시작이 부담스러운 상태」)의 실제 사용 흐름을 3노드 StateGraph 및 외부 안전 파이프라인에 1:1로 대응시킨다.

| 도면 / 화면 캡처 1 | 도면 / 화면 캡처 2 |
| :---: | :---: |
| ![Main Workflow — 상위 3노드 StateGraph 및 8개 조건부 전이](assets/workflow-guide/full_01_bilingual.png)<br/><sub>Main Workflow — 상위 3노드 StateGraph 및 8개 조건부 전이</sub> | ![Stage 0 실제 화면: 첫 목표 정하기 (「행동 추천받기」 → START)](assets/workflow-guide/00c_start_route_intent.png)<br/><sub>Stage 0 실제 화면: 첫 목표 정하기 (「행동 추천받기」 → START)</sub> |

| 도면 / 화면 캡처 1 | 도면 / 화면 캡처 2 |
| :---: | :---: |
| ![외부 안전 파이프라인: safety_guard() → enter_support()](assets/workflow-guide/wf_00b_safety_guard.png)<br/><sub>외부 안전 파이프라인: safety_guard() → enter_support()</sub> | ![위기 보호 실제 화면: /support (109 상담 연결 카드)](assets/workflow-guide/00b_external_support_109.png)<br/><sub>위기 보호 실제 화면: /support (109 상담 연결 카드)</sub> |

| 시나리오 흐름 (도현) | 소프트웨어 화면 (Route / UI) | LangGraph 노드 / 파이프라인 | 인터럽트 및 전이 키 |
| --- | --- | --- | --- |
| Step 0. 가치 선택 후 시작 | /start (ValueStep → IdleStage) | START → route_intent(state) | intent="HABIT" → "shape" |
| Step 0-S. 위기 신호 감지 시 | /support (SupportCard, 109 연결) | FastAPI safety_guard(request) | "support" (그래프 미실행 보호) |
| Step 1. 첫 행동 + 계기 입력 | /start (ProposalStage, 직접 쓰기) | Node 1: ActionShapingNode | interrupt("first_action") → "confirm" |
| Step 2. 원클릭 확정 및 게시 | /today (ActiveStage) + 3D 세계 | Node 2: ProposalConfirmNode | preconfirmed → goals.db ("end") |
| Step 3. 미실천 장벽 회고 | /today (MissedReport → Dialogue) | Node 3: ReflectionNode | interrupt("review", <=3턴) → "replan" |
| Step 4. 1분 첫 동작 재제안 | /today (ApprovalStage, 1분 행동) | Node 3 → Node 1 → Node 2 순환 | auto_shrink=True → "confirm" |

---

## Node 1 — ActionShapingNode (행동 구체화 및 단계 세분화 Subgraph)

- **핵심 요지**: 도현이 선택한 가치(「고마운 마음을 표현하고 싶어요」)와 방식(「짧은 글로 전하기」)을 5분짜리 최소 행동(MVA)으로 깎아내고, 실행 가능성을 코드로 검증한다.

| 도면 / 화면 캡처 1 | 도면 / 화면 캡처 2 |
| :---: | :---: |
| ![노드 캡처: Subgraph ActionShapingNode (생성 ↔ 검증 루프)](assets/workflow-guide/wf_01_action_shaping.png)<br/><sub>노드 캡처: Subgraph ActionShapingNode (생성 ↔ 검증 루프)</sub> | ![화면 캡처: ProposalStage (5분 문자 보내기 + 계기 직접 쓰기)](assets/workflow-guide/01_action_shaping_proposal.png)<br/><sub>화면 캡처: ProposalStage (5분 문자 보내기 + 계기 직접 쓰기)</sub> |

- **1-1. ActionShapingLLM (Action Shaping Agent)**: 가치, 편한 방식, 실천 계기(cue), 회고에서 전달된 장벽(barrier)을 바탕으로 당장 시작 가능한 최소 행동(MVA) 또는 다단계 하위 과업을 생성한다.
- **1-2. AllocateAndValidateMVA (규칙 기반 검증 코드)**: 첫 행동 시간 상한, 부담 점수(friction_score <= 2), 가용 시간대 충돌 없는 배치(allocate)를 코드로 검사하며 기준 미달 시 "retry"로 즉시 다시 생성한다.

| 1:1 매칭 항목 | 도현 시나리오 실제 입출력 (화면 캡처 기준) | 워크플로우 내부 처리 (State / Schema) | 조건부 전이 |
| --- | --- | --- | --- |
| 입력 맥락 | 관계 영역 / 「고마운 마음을 표현하고 싶어요」 / 「짧은 글로 전하기」 | habit_entry (area, value, preference) | START → "shape" |
| 생성된 최소 행동 | 목표: 가까운 사람과 마음 나누기 / 행동: 문자 한 줄 보내기 (약 5분) | ActionShapingLLM → interrupt("first_action") | ProposalStage 표시 |
| 사용자 계기 결합 | 「직접 쓰기」 선택 → 「저녁 식사 후 물 한 모금 마신 뒤」 입력 | PracticeAction.cue 업데이트 + preconfirmed=True | "allocate" 검증 진입 |
| MVA 및 배치 검증 | 단일 5분 행동 검증 통과 → 초안(draft v1) 생성 | AllocateAndValidateMVA 성공 | "confirm" → Node 2 |

---

## Node 2 — ProposalConfirmNode (사용자 승인 확인 및 계획 최종 저장 Node)

- **핵심 요지**: 도현이 「이 계획으로 정하기」를 누르면 승인한 초안 버전과 일정 충돌 여부를 확인한 뒤 goals.db에 최종 계획을 저장하고 3D 석기 시대 세계를 연다. 부담스러울 때는 축소나 휴식으로 되돌린다.

| 도면 / 화면 캡처 1 | 도면 / 화면 캡처 2 |
| :---: | :---: |
| ![노드 캡처: ProposalConfirmNode 및 revise / end 분기](assets/workflow-guide/wf_02_proposal_confirm.png)<br/><sub>노드 캡처: ProposalConfirmNode 및 revise / end 분기</sub> | ![화면 캡처: /today 확정된 오늘의 실천 카드 및 3D 석기 시대 세계](assets/workflow-guide/02_proposal_confirm_active.png)<br/><sub>화면 캡처: /today 확정된 오늘의 실천 카드 및 3D 석기 시대 세계</sub> |

- **2-1. 중복 확인 생략 (preconfirmed=True)**: ProposalStage에서 행동과 계기를 이미 확인하고 승인한 경우 같은 내용을 다시 묻지 않고 곧바로 goals.db 저장 단계로 넘어간다.
- **2-2. 초안 버전 및 일정 충돌 확인 후 일괄 저장**: 승인한 초안 버전(draft_id, version)이 맞는지와 승인 도중 일정이 바뀌지 않았는지를 확인한 뒤, 하나의 DB 트랜잭션으로 묶어 저장한다.

| 사용자 액션 (UI) | Command(resume=...) 페이로드 | ProposalConfirmNode 실행 로직 | 전이 및 화면 변화 |
| --- | --- | --- | --- |
| 이 계획으로 정하기 (첫 확정) | preconfirmed=True 자동 통과 | 즉시 ctx.records.commit()으로 goals.db 저장 | "end" → /today ActiveStage |
| 이 계획으로 정하기 (재승인) | action="approve" (draft_id, v) | 버전 및 캘린더 충돌 검사 후 확정 계획 커밋 | "end" (CONFIRMED) |
| 더 작게 / 단계 분할 / 시간 변경 | "shrink" | "detail" | "reschedule" | state.barrier 에 조정 플래그 기록 후 재구체화 | "revise" → ActionShapingNode |
| 오늘은 쉬기 | action="rest" | 패널티 없이 휴식 상태로 안전 종료 | "end" (RESTING) |
| 해봤어요 (실천 완료 클릭) | POST /api/goals/.../complete | 완료 이력 기록 + 2n+1 달성 시 다음 시대 이동 가능 | 석기 1/3 진행 및 토스트 표시 |

---

## Node 3 — ReflectionNode (장벽 탐색 회고 Subgraph) 및 1분 첫 동작 순환

- **핵심 요지**: 도현이 문자를 보내지 못한 날 「잘 안 됐어요」를 누르면, 자책 대신 방해 요인(「너무 크게 느껴졌어요」)을 듣고 "replan" 전이로 1분짜리 첫 동작 초안을 다시 제안한다.

| 도면 / 화면 캡처 1 | 도면 / 화면 캡처 2 |
| :---: | :---: |
| ![노드 캡처: Subgraph ReflectionNode 및 replan 순환 간선](assets/workflow-guide/wf_03_reflection.png)<br/><sub>노드 캡처: Subgraph ReflectionNode 및 replan 순환 간선</sub> | ![화면 캡처: 공감 말풍선 + 「더 작게 다시 하기 (추천)」](assets/workflow-guide/03b_reflection_dialogue.png)<br/><sub>화면 캡처: 공감 말풍선 + 「더 작게 다시 하기 (추천)」</sub> |

| 도면 / 화면 캡처 1 | 도면 / 화면 캡처 2 |
| :---: | :---: |
| ![진입 캡처: 「잘 안 됐어요」 → 「너무 크게 느껴졌어요」 칩 선택](assets/workflow-guide/03a_reflection_missed_report.png)<br/><sub>진입 캡처: 「잘 안 됐어요」 → 「너무 크게 느껴졌어요」 칩 선택</sub> | ![순환 결과 캡처: 1분 첫 동작으로 자동 축소된 내일 실천 초안](assets/workflow-guide/01b_replan_auto_shrink.png)<br/><sub>순환 결과 캡처: 1분 첫 동작으로 자동 축소된 내일 실천 초안</sub> |

| 시나리오 순환 단계 | 실제 화면 상호작용 (도현 ↔ 조력자) | 실행 노드 및 바인딩 도구 | 조건부 전이 |
| --- | --- | --- | --- |
| 1. 미실천 장벽 선택 | 「잘 안 됐어요」 → 사전 칩 「너무 크게 느껴졌어요」 → 「이야기하기」 | ReadHabitContext (맥락 로드) | "llm" → BarrierReflectionLLM |
| 2. 탓하지 않는 공감 및 추천 | 조력자: 「시작하기에 조금 컸던 것 같아요. 첫 동작만 남겨 볼까요?」 | BarrierReflectionLLM (@tool 14일 이력) | "ask" → ReviewInterrupt |
| 3. 추가 대화 (선택) | 「더 하고 싶은 말이 있나요?」 자유 입력 (최대 3턴 제한으로 과몰입 방지) | ReviewInterrupt (action="reply") | "reply" → ReadHabitContext |
| 4. 자동 축소 요청 | 「더 작게 다시 하기 (추천)」 → 「더 작은 첫 동작 추천받기」 클릭 | ReviewInterrupt ("replan", auto_shrink) | "replan" → ActionShapingNode |
| 5. 1분 첫 동작 재확정 | 5분 문자 보내기 → 「첫 동작 한 가지 적기 (1분)」으로 축소 제안 | ActionShapingNode → ProposalConfirmNode | ApprovalStage ("이 계획으로 정하기") |
