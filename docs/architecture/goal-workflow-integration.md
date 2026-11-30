# 다단계 과업 계획 워크플로우 통합

이 문서의 14개 노드는 다단계 과업 계획과 기존 세션을 위한 경로다. 앱에서 기본으로 여는 9개 노드 습관 미션은 [가치에서 첫 행동으로](value-to-first-action.md), [서버 안내](../../server/README.md), [제품 기술 스택](../tech-stack.md)에서 확인할 수 있다.

앱의 요청을 인증된 세션에 연결하고, LangGraph가 사용자의 선택을 기다렸다 이어갑니다.
계획의 확정·일정 배치·보상 지급은 코드가 담당합니다.

## 호출 흐름

1. 앱은 목표·가치·성향·루틴·과업·가용 시간을 `/api/goals/start`로 보냅니다.
2. `GoalService`는 세션과 요청 ID를 확인하고 원래 입력의 지문을 저장합니다.
3. `GoalWorkflow`는 14개 노드와 조건 분기로 계획·토픽·회고·대화를 처리합니다.
4. Director와 Analysis의 독립 준비가 끝나면 Act-Planner를 호출합니다.
5. 토픽 선택·조건 보완·계획 승인·회고 선택은 interrupt로 앱에 전달합니다.
6. 앱은 thread·interrupt·초안 버전을 유지해 `/api/goals/resume`으로 응답합니다.
7. 승인 후 일정과 계획을 저장하고 실행을 종료합니다.
8. 앱의 완료 입력은 특정 단계의 완료·보상으로 기록합니다.

`ConversationNode`와 조건 안내는 Counselor, 회고는 Analysis가 담당합니다.
관리 LLM은 두지 않으며 부모 그래프와 서버 코드가 실행을 조정합니다.

## 보존 코드와의 호환

| 기존 기반 | 연결 방식 |
|---|---|
| FastAPI Bearer 세션 | 인증된 session_id만 그래프의 user로 주입 |
| SessionView | goal_workspace 필드를 추가해 기존 큐·오류 화면 재사용 |
| SessionEngine | 입력 선저장·동일 ID 재전송 유지, 새 완료 입력의 단계·시각 보존 |
| AsyncSqliteSaver | 서버 수명주기에 연결해 재시작 후 같은 승인 대기 복원 |
| effects·ACK | 단계 완료 후 안정된 effect ID로 기존 출력·ACK 경로 연결 |
| 공통 지원 | 지원 epoch를 읽어 이전 실행을 만료하고 새 입력으로 복귀 |
| 이전 활동 DB | 데이터를 이동·삭제하지 않고 과거 기록의 읽기·완료 호환 유지 |

`app.db`는 인증·지원·공통 출력의 기준이고, `goals.db`는 새 목표·일정의 기준입니다.
두 저장소를 가로지르는 처리에는 요청 영수증과 안정된 effect ID를 사용합니다.
완료 이후 응답이 유실되어도 같은 요청을 재전송해 출력 생성까지 복구합니다.
모델 추론이나 사용자 대기 동안 업무 DB 트랜잭션을 열어두지 않습니다.

## 입력·재개 계약

같은 요청 ID에 다른 내용이 오면 충돌로 반환합니다.
승인에는 draft_id와 version, 모든 재개에는 interrupt_id가 필요합니다.
응답 유실 후 재전송은 이전 결정을 다음 질문에 다시 적용하지 않습니다.
완료에는 plan_id·version·step_id·occurred_at을 사용합니다.
완료 시각은 클라이언트 입력 때 고정하고 재시작 후에도 바꾸지 않습니다.
선행 단계 미완료, 승인 전 입력, 타인 계획, 오래된 승인 버전은 충돌로 반환합니다.

지원 입력은 공통 서버가 즉시 처리하고 앱은 지원 화면을 표시합니다.
복귀 버튼은 새 입력과 현재 support_epoch를 전달합니다.
복귀는 기존 승인 대기를 재개하지 않으며, 새 요청에서 다시 계획합니다.

## 화면 연결 범위

API 모드에서 홈은 목표·일정 화면으로 연결됩니다.
월·주·일 목표, 가치·선호·루틴, 과업 목록과 가용 시간의 기본 입력을 제공합니다.
토픽 선택·조건 보완·승인·취소·단계 완료·회고·질문을 연결했습니다.
기록장에는 새 단계 완료 기록을 표시합니다.
예시 모드는 기존 합성 활동 시나리오를 분리해 보존합니다.
현재 GUI의 시간 창은 ‘지금부터 가능한 시간’이며, 정밀 캘린더 편집은 후속 화면입니다.

## 실행 경계

기본 통합은 DemoRoles를 사용합니다. 실제 모델용 LangChainRoles는 별도 주입 인터페이스입니다.
앱은 캘린더에서 사용자가 고른 바쁜 시간을 저장하고, 승인된 단계의 완료를 보고합니다. 첫 세계의 성장과 화면 반응은 [마을 제작 계획](first-world-gameplay.md)을 따릅니다.

## 참고

- [부모 그래프](../../server/app/domains/workflow/engine/main_graph.py) · [상세 계획 서브그래프](../../server/app/domains/workflow/engine/detail_graph.py)
- [서버 연결 코드](../../server/app/domains/workflow/service.py)
- [새 화면](../../mobile/src/components/GoalWorkspace.tsx)
- [다이어그램](../../diagrams/README.md)
- [LangGraph interrupt 공식 문서](https://docs.langchain.com/oss/python/langgraph/interrupts)
- [Expo Router SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/router/)
