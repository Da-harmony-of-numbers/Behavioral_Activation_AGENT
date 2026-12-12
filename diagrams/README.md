# 워크플로우 다이어그램

Activator의 `Main Workflow`는 행동활성화(BA)의 본질적인 임상 순환 고리에 집중하여 **3개 핵심 노드**(`ActionShapingNode`, `ProposalConfirmNode`, `ReflectionNode`)와 **8개 조건부 전이**(`add_conditional_edges`)로 동작한다. 상위 `StateGraph` 내부에는 **2개의 독립된 임상 에이전트 서브그래프**(`ActionShapingNode`, `ReflectionNode`)가 내장되어 있으며, 위기 감지(`safety.py`)와 `109` 상담 전환(`/support`)은 FastAPI 요청 파이프라인에서 선제적으로 수행한다. 모든 순서도는 ISO 5807 직교 플로우차트 규격과 LangGraph 공식 문서 용어(`START`, `END`, `Subgraph`, `Runtime[Context]`, `AsyncSqliteSaver`, `interrupt()`, `Command(resume=...)`, `@tool`, `route_intent(state)`, `state["route"]`)를 따른다.

## 1. ISO 5807 흑백 직교 플로우차트 (`png/` 및 `svg/`)

| 보고 싶은 내용 | 한국어 버전 | 영어 버전 | LangGraph Graph API 원본 |
| --- | --- | --- | --- |
| 상위 3노드 `StateGraph` 및 조건부 전이 | [한국어 PNG](png/01_node_workflow.png) / [병기 PNG](png/01_node_workflow_bilingual.png) | [English PNG](png/01_node_workflow_en.png) | [Main Workflow (`xray=False`)](native/main-workflow.png) |
| 2개 임상 `Subgraph` 확장 및 에이전트 협업 | [한국어 PNG](png/02_multi_agent_workflow.png) | [English PNG](png/02_multi_agent_workflow_en.png) | [Multi-Agent (`xray=True`)](native/main-workflow-xray.png) |
| 전체 시스템 런타임, 체크포인터, 3-SQLite, 3D 세계 | [한국어 PNG](png/03_system_architecture.png) | [English PNG](png/03_system_architecture_en.png) | [6계층 아키텍처 (Swiss)](swiss/png/fig_4_1_six_layer_architecture.png) |
| 저마찰 온보딩, 단일 확정, 회고, 세계 진화 여정 | [한국어 PNG](png/user-workflows.png) | [English PNG](png/user-workflows_en.png) | 완료 기록 및 `2n+1` 진화는 Activator API에서 처리 |

## 2. 행동활성화 프론트엔드 GUI 테마 버전 (`png/gui/`, `svg/gui/`, `pdf/gui/`)

프론트엔드 웹 앱(`web/src/styles.css`, `paper-filters.tsx`, `panel.tsx`, `button.tsx`, `icon.tsx`)의 실제 디자인 토큰(`Jua` 서체, `#paper-cut` 종이 재단 질감 필터, Forest/Moss/Parchment/Clay 입체 표면, 2색 아이콘)을 그대로 입힌 발표 및 시연용 도면이다.

| 보고 싶은 내용 | 한국어 버전 (`png/gui/`) | 영어 버전 (`png/gui/`) |
| --- | --- | --- |
| 상위 3노드 `StateGraph` 및 조건부 전이 | [한국어 PNG](png/gui/01_node_workflow.png) / [병기 PNG](png/gui/01_node_workflow_bilingual.png) | [English PNG](png/gui/01_node_workflow_en.png) |
| 2개 임상 `Subgraph` 확장 및 에이전트 협업 | [한국어 PNG](png/gui/02_multi_agent_workflow.png) | [English PNG](png/gui/02_multi_agent_workflow_en.png) |
| 전체 시스템 런타임, 체크포인터, 3-SQLite, 3D 세계 | [한국어 PNG](png/gui/03_system_architecture.png) | [English PNG](png/gui/03_system_architecture_en.png) |
| 저마찰 온보딩, 단일 확정, 회고, 세계 진화 여정 | [한국어 PNG](png/gui/user-workflows.png) | [English PNG](png/gui/user-workflows_en.png) |

`png/`, `svg/`, `pdf/`(및 각각의 `gui/` 하위 폴더)에는 한국어본과 영어본(`*_en`)을 함께 제공하며, `native/`의 JSON과 Mermaid는 컴파일된 LangGraph 인스턴스에서 직접 추출한다. [폰트 라이선스](D2Coding-LICENSE.txt)
