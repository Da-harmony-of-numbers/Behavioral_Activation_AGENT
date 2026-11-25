# 목표·일정 관리 워크플로우 다이어그램

앱에서 **오늘의 미션**을 누르면 `HABIT` 경로가 열린다. Habit Agent가 행동을 제안하고 Schedule Agent가 실행할 시간을 제안한다. 여러 과업을 단계로 나누고 우선순위를 정하는 `PLAN`은 별도의 서버 경로다.

## 설계도

| 그림 | 무엇을 읽을 수 있나 | 파일 |
| --- | --- | --- |
| 노드 워크플로우 | 9개 업무 노드의 주요 전이. 첫 습관 선택, 회고, 시간 변경, 행동 축소, 승인과 휴식 경로 | [한글 SVG](svg/01_node_workflow.svg) · [PNG](png/01_node_workflow.png) · [Mermaid](sources/01_node_workflow.mmd) |
| 노드 워크플로우 · 코드 이름 | 같은 그림의 한글 명칭 아래에 실제 `StateGraph` 등록 이름을 병기 | [SVG](svg/01_node_workflow_bilingual.svg) · [PNG](png/01_node_workflow_bilingual.png) · [Mermaid](sources/01_node_workflow_bilingual.mmd) |
| 에이전트 워크플로우 | Habit Agent의 습관·행동 제안과 회고, Schedule Agent의 시간 선택, 각 역할의 읽기 도구와 코드의 승인 처리 | [SVG](svg/02_multi_agent_workflow.svg) · [PNG](png/02_multi_agent_workflow.png) · [Mermaid](sources/02_multi_agent_workflow.mmd) |
| 통합 시스템 | 앱 프로필·목표·입력 큐, FastAPI, 두 그래프, SQLite 저장소와 보상. 회색 점선 상자는 후속 설계 | [SVG](svg/03_system_architecture.svg) · [PNG](png/03_system_architecture.png) · [Mermaid](sources/03_system_architecture.mmd) |

노드 그림의 붉은 점선 상자 `enter_support()`는 서버 함수다. 지원 처리를 마치면 그래프는 종료된다. 계획을 승인하면 서버가 일정을 다시 검사하고 저장한다. 이후 앱의 완료 요청에서 서버가 포인트와 수집품을 기록한다.

`PLAN`에서 `general`은 중요도, `rush`는 마감을 우선한다. 3단계 과업의 예시는 13점 → 26점 → 61점이며, 전체 과업 완료 시 수집품 3종 중 하나를 추첨한다. 하루 미션은 한 단계다. 외부 캘린더 자동 연동, 앱의 다단계 계획 진입점과 중요도·마감 입력, 우주선 성장·행성 이동은 후속 설계다. [기술 스택과 구현 범위](../docs/tech-stack.md)

## LangGraph Graph API 원본

시작·종료 기호를 제외한 노드 수다. 전이 수에는 자기 자신으로 돌아오는 전이를 포함한다. 모든 분기와 종료 경로는 아래 원본에서 확인할 수 있다.

| 실행 경로 | 노드 / 전이 | 파일 |
| --- | --- | --- |
| 오늘의 습관 미션 `HABIT` | 9 / 27 | [SVG](native/habit-workflow.svg) · [PNG](native/habit-workflow.png) · [Mermaid](native/habit-workflow.mmd) · [JSON](native/habit-workflow.json) |
| 다단계 과업 계획 `PLAN` 등 | 14 / 30 | [SVG](native/workflow.svg) · [PNG](native/workflow.png) · [Mermaid](native/workflow.mmd) · [JSON](native/workflow.json) |
| 다단계 과업 계획의 병렬 준비 | 3 / 5 | [SVG](native/preparation.svg) · [PNG](native/preparation.png) · [Mermaid](native/preparation.mmd) · [JSON](native/preparation.json) |

준비 그래프의 Director·Analysis는 `PLAN`의 역할이다. 기본 습관 경로에서는 두 역할이 행동 제안 → 시간 제안 순서로 협력한다.

## 재생성

저장소 루트에서 다음 순서로 실행한다.

```sh
(cd server && uv run --frozen python -m scripts.export_goal_graphs)
python3 server/scripts/label_goal_diagram.py
NODE_PATH="$PWD/mobile/node_modules" node diagrams/render.cjs
```

첫 명령은 컴파일한 그래프에서 `draw_mermaid()`와 `to_json()`을 추출한다. 두 번째 명령은 한글 그림과 그래프 등록 이름으로 병기본을 만든다. 마지막 명령은 [검사 결과](render-check.json)와 SVG·PNG 일곱 쌍을 갱신한다.

렌더링에는 Playwright의 Chromium, Mermaid 11 브라우저 번들, FontTools의 `pyftsubset`, D2Coding Regular·Bold TTC를 사용한다. `MERMAID_JS`에 로컬 `mermaid.min.js` 경로를 지정하거나 Node 모듈 경로에 Mermaid를 설치한다. 시스템 Chrome을 쓰면 `CHROME_PATH`, 폰트가 기본 macOS 설치 경로 밖에 있으면 `D2CODING_TTC`를 지정한다. SVG에는 사용한 글자를 포함한다. [폰트 라이선스](D2Coding-LICENSE.txt)
