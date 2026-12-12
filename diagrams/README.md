# 워크플로우 다이어그램

Activator의 `Main Workflow`는 행동활성화(BA)의 본질적인 임상 순환 고리에 집중하여 **3개 핵심 노드**(`ActionShapingNode`, `ProposalConfirmNode`, `ReflectionNode`)와 **8개 조건부 전이**로 동작한다. 상위 그래프 내부에는 **2개의 독립된 임상 에이전트 서브그래프**(`ActionShapingNode`, `ReflectionNode`)가 내장되어 있으며, 위기 감지(`safety.py`)와 `109` 상담 전환(`/support`)은 FastAPI 요청 파이프라인에서 선제적으로 수행한다. PHQ-9 선별 문진과 사전 반복 일상 질문은 제거되었고, 온보딩 직후 첫 행동과 실천 계기(직접 쓰기 포함)를 단일 클릭으로 확정한다.

| 보고 싶은 내용 | 설명 그림 | 실제 그래프 (LangGraph Graph API) |
| --- | --- | --- |
| 저마찰 온보딩부터 단일 확정, 회고, 13시대 세계 진화까지 | [사용자 여정](svg/user-workflows.svg) / [PNG](png/user-workflows.png) | 완료 기록 및 세계 진화(`2n+1`)는 Activator API에서 처리 |
| 3개 핵심 노드 연결, 진입 분기(`route_intent`), 단일 승인과 재조정 | [노드](svg/01_node_workflow.svg) / [코드명 병기](svg/01_node_workflow_bilingual.svg) | [Main Workflow (`xray=False`, 5 정점 / 8 간선)](native/main-workflow.svg) |
| 2개 임상 서브그래프(`Action Shaping`, `Barrier & Reflection`) 협업 | [에이전트 역할](svg/02_multi_agent_workflow.svg) / [PNG](png/02_multi_agent_workflow.png) | [Multi-Agent Subgraphs (`xray=True`, 12 정점 / 21 간선)](native/main-workflow-xray.svg) |
| 온보딩, Activator API, 그래프, 3-SQLite 저장소, 13시대 세계 | [시스템 구성](svg/03_system_architecture.svg) / [PNG](png/03_system_architecture.png) | [6계층 아키텍처 (Swiss)](swiss/svg/fig_4_1_six_layer_architecture.svg) |

`ActionShapingNode` 서브그래프는 `ActionShapingLLM <-> AllocateAndValidateMVA` 루프로 최소 행동 기준(`is_mva`)과 시간 배치(`allocate()`)를 검증하며, [입력 맥락](swiss/svg/fig_3_3_plan_context.svg)과 [단일 승인으로 이어지는 내부 루프](swiss/svg/fig_3_5_plan_planner.svg)를 별도 도면으로 확인할 수 있다. `ReflectionNode` 서브그래프는 `ReadHabitContext -> BarrierReflectionLLM -> ReviewInterrupt` 루프를 통해 미실천 시 최대 3턴의 판단 없는 장벽 대화를 수행한 뒤 `replan`(`auto_shrink`)으로 더 작은 행동을 제안한다.

`sources/`에는 편집 가능한 Mermaid 원본을, `svg/`와 `png/`(및 로컬 배포본의 `pdf/`, `schematic/`)에는 렌더링된 도면을 둔다. `native/`의 JSON과 Mermaid는 컴파일된 LangGraph 인스턴스에서 직접 추출하며, `swiss/`에는 아키텍처 보고서용 흑백 도면을 둔다. 파일명이 `-proposed`로 끝나는 자료는 초기 설계 시안 아카이브다.

## 재생성

```sh
(cd server && uv run --frozen python -m scripts.export_goal_graphs)
python3 server/scripts/label_goal_diagram.py
NODE_PATH="$PWD/mobile/node_modules" node diagrams/render.cjs
```

렌더링에는 Playwright Chromium, Mermaid 11, D2Coding TTC, FontTools의 `pyftsubset`이 필요하다. 별도 설치 경로는 `MERMAID_JS`, `CHROME_PATH`, `D2CODING_TTC` 환경변수로 지정할 수 있다. 렌더러는 글자 넘침, 노드 겹침, `native/` 도면과 Graph API JSON의 정점 및 간선 수 일치를 자동으로 검증한다. [검사 결과](render-check.json) / [폰트 라이선스](D2Coding-LICENSE.txt)
