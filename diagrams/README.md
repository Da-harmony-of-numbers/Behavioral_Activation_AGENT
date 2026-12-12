# 워크플로우 다이어그램

Activator의 `Main Workflow`는 행동활성화(BA)의 본질적인 임상 순환 고리에 집중하여 **3개 핵심 노드**(`ActionShapingNode`, `ProposalConfirmNode`, `ReflectionNode`)와 **8개 조건부 전이**(`add_conditional_edges`)로 동작한다. 상위 `StateGraph` 내부에는 **2개의 독립된 임상 에이전트 서브그래프**(`ActionShapingNode`, `ReflectionNode`)가 내장되어 있으며, 위기 감지(`safety.py`)와 `109` 상담 전환(`/support`)은 FastAPI 요청 파이프라인에서 선제적으로 수행한다. 모든 순서도는 ISO 5807 직교 플로우차트 규격과 LangGraph 공식 문서 용어(`START`, `END`, `Subgraph`, `Runtime[Context]`, `AsyncSqliteSaver`, `interrupt()`, `Command(resume=...)`, `@tool`, `route_intent(state)`, `state["route"]`)를 따른다.

| 보고 싶은 내용 | 한국어 버전 (`png/` 및 `svg/`) | 영어 버전 (`png/` 및 `svg/`) | LangGraph Graph API 원본 |
| --- | --- | --- | --- |
| 상위 3노드 `StateGraph` 및 조건부 전이 | [한국어 PNG](png/01_node_workflow.png) / [병기 PNG](png/01_node_workflow_bilingual.png) / [SVG](svg/01_node_workflow.svg) | [English PNG](png/01_node_workflow_en.png) / [SVG](svg/01_node_workflow_en.svg) | [Main Workflow (`xray=False`)](native/main-workflow.png) |
| 2개 임상 `Subgraph` 확장 및 에이전트 협업 | [한국어 PNG](png/02_multi_agent_workflow.png) / [SVG](svg/02_multi_agent_workflow.svg) | [English PNG](png/02_multi_agent_workflow_en.png) / [SVG](svg/02_multi_agent_workflow_en.svg) | [Multi-Agent (`xray=True`)](native/main-workflow-xray.png) |
| 전체 시스템 런타임, 체크포인터, 3-SQLite, 3D 세계 | [한국어 PNG](png/03_system_architecture.png) / [SVG](svg/03_system_architecture.svg) | [English PNG](png/03_system_architecture_en.png) / [SVG](svg/03_system_architecture_en.svg) | [6계층 아키텍처 (Swiss)](swiss/png/fig_4_1_six_layer_architecture.png) |
| 저마찰 온보딩, 단일 확정, 회고, 세계 진화 여정 | [한국어 PNG](png/user-workflows.png) / [SVG](svg/user-workflows.svg) | [English PNG](png/user-workflows_en.png) / [SVG](svg/user-workflows_en.svg) | 완료 기록 및 `2n+1` 진화는 Activator API에서 처리 |

`ActionShapingNode` 서브그래프는 `ActionShapingLLM <-> AllocateAndValidateMVA` 루프로 최소 행동 기준(`is_mva`)과 시간 배치(`allocate()`)를 검증하며, `ReflectionNode` 서브그래프는 `ReadHabitContext -> BarrierReflectionLLM -> ReviewInterrupt` 루프를 통해 미실천 시 최대 3턴의 판단 없는 장벽 대화를 수행한 뒤 `"replan"` 전이로 더 작은 행동을 제안한다.

`png/`, `svg/`, `pdf/`에는 한국어본과 영어본(`*_en`) 도면을 함께 제공하며, `native/`의 JSON과 Mermaid는 컴파일된 LangGraph 인스턴스에서 직접 추출한다. [폰트 라이선스](D2Coding-LICENSE.txt)
