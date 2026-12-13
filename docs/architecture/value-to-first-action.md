# 가치에서 첫 행동으로

첫 방문에서는 호칭(선택), 삶의 영역, 소중한 가치 문장, 나에게 편한 실행 방식을 확인한 뒤 PHQ-9 설문이나 사전 루틴 질문 없이 곧바로 첫 행동 구체화로 진입한다. 실천 계기(`cue`)는 구체적인 행동이 제안된 카드에서 그 행동을 보며 한 번만 선택한다.

## 화면과 순수 3노드 그래프의 연결

| 사용자의 선택 | 앱과 서버(`Main Workflow`)의 동작 |
| --- | --- |
| 호칭을 입력하거나 건너뛰고 영역 선택 | 호칭이 없으면 생략한 질문을 표시한다. 다섯 삶의 영역 중 하나를 선택한다. |
| 가치를 나중에 정하기 | 선택한 영역을 `AREA_ONLY`로 저장한다. 재방문 시 가치 문장 입력으로 복귀한다. |
| 가치 문장 및 실행 선호 확인 | `VALUE_CONFIRMED`를 저장하고 `onboarding_step`이 즉시 `first_plan`이 된다. |
| 추천받기 / 직접 정하기 (`HABIT_SETUP`) | `START` 조건부 분기(`route_intent`)를 통해 `ActionShapingNode`(`Action Shaping Agent`)로 진입한다. 가치, 실행 선호, 최근 장면(`scene`), 에너지 수준(저에너지 시 5분 이하 상한)을 바탕으로 혼자 시작해 끝을 확인할 수 있는 최소 시작 행동을 도출한다. |
| 행동 및 계기(`cue`) 단일 확정 (`ProposalStage`) | 제안된 행동 문구와 **"언제 해볼까요?"**(`아침에 일어나서`, `점심을 먹고 나서`, `집에 돌아와서`, `잠들기 전`, `편한 때`, `직접 쓰기`)를 한 카드에서 확인하고 `[이 계획으로 정하기]`를 누르면, `ProposalConfirmNode`가 중복 승인 단계 없이 초안 버전과 중복 여부를 확인한 뒤 곧바로 계획을 저장한다. 시각 배정이 주어진 경우에는 Python `allocate()`가 일정 충돌 없는 슬롯을 검증한다. |
| 완료 회고 및 미실천 대화형 장벽 회고 (`HABIT_REVIEW`) | `ReflectionNode`(`Barrier & Reflection Agent`)가 전용 `@tool get_habit_history`로 최근 14일 실천과 회고를 조회한다. 완료한 날에는 성취를 돌아보고, 하지 못한 날(`outcome="missed"`)에는 자책 없는 말투로 최대 3턴 대화하며 장벽을 파악해 `더 작게(shrink)`, `시간/계기 바꾸기(reschedule)`, `다른 행동(swap)`, `쉬기(rest)`를 추천한다. |
| 회고 후 다음 실천 연결 | 사용자가 회고 화면에서 다음 행동을 직접 확정한 경우 즉시 커밋하며, 에이전트에게 더 작은 첫 동작 추천(`auto_shrink`)을 위임한 경우에만 `ActionShapingNode`로 핸드오프되어 새 초안 카드를 제시한다. |

공식 LangGraph Graph API로 추출한 최신 3노드 다이어그램은 [main-workflow.png](../../diagrams/native/main-workflow.png) 및 [main-workflow-xray.png](../../diagrams/native/main-workflow-xray.png), 상세 아키텍처 명세는 [minimal-ba-workflow-design.md](minimal-ba-workflow-design.md)에서 확인할 수 있다.
