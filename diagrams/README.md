# Workflow diagrams

기존 디자인 원본과 실제 Graph API 추출본을 함께 관리합니다.

| 파일 | 내용 |
|---|---|
| [한글·코드 이름 병기](svg/01_node_workflow_bilingual.svg) · [PNG](png/01_node_workflow_bilingual.png) | 기존 한글·디자인 유지, 14개 실제 노드 이름을 각 노드 안에 추가 |
| [기존 노드 그림](svg/01_node_workflow.svg) | 한글 명칭 원본 |
| [멀티 에이전트](svg/02_multi_agent_workflow.svg) | 네 역할과 병렬 준비·직렬 생성 |
| [통합 시스템](svg/03_system_architecture.svg) | 앱·기기·서버·그래프·저장 연결 |
| [Native workflow](native/workflow.svg) · [PNG](native/workflow.png) | 컴파일한 부모 그래프에서 직접 추출 |
| [Native preparation](native/preparation.svg) · [PNG](native/preparation.png) | Director·Analysis 병렬 준비와 MergeContext 합류 |

`native/*.mmd`는 `compiled.get_graph().draw_mermaid()`의 출력입니다.
`native/*.json`은 같은 그래프의 `to_json()` 출력입니다.
부모 그래프는 14개 업무 노드와 START·END, 30개 엣지로 구성됩니다.
준비 그래프는 DirectorAgent·AnalysisAgent·MergeContext와 START·END로 구성됩니다.
Act-Planner와 Counselor 호출은 부모 업무 노드 내부에 있어 native 준비 그래프에 별도 노드로 표시되지 않습니다.

기존 설명용 노드 그림은 서버 함수 `enter_support()`를 바깥 점선 영역에 펼쳐 보여줍니다.
native 그림에는 등록된 노드·엣지만 표시되므로 이 서버 함수를 별도 노드로 추가하지 않았습니다.
START·END는 native에서 `__start__`, `__end__`로 표시됩니다.

재추출:

```sh
cd server
uv run python -m scripts.export_goal_graphs
uv run python -m scripts.label_goal_diagram
```

Mermaid 렌더러로 native/*.mmd를 SVG·PNG로 출력할 수 있습니다.
예: `npx @mermaid-js/mermaid-cli -i diagrams/native/workflow.mmd -o diagrams/native/workflow.svg`
현재 이미지들은 로컬 Mermaid 렌더러로 생성했습니다. 노드 이름 병기본의 텍스트 넘침 검사 결과는 render-check.json에 있습니다.
한글 폰트 고지는 D2Coding-LICENSE.txt에 보존했습니다.
