# 목표·일정 계획 데모

`server/`에서 합성 데이터를 사용해 Main Workflow의 상세 계획 경로를 실행합니다. 데모는 임시 디렉터리에 서버를 열고 앱과 같은 HTTP API로 상태 확인, 단계 제안, 사용자 승인과 완료 보고를 진행합니다.

```sh
uv sync --frozen
uv run python -m examples.goal_workflow.demo
```

[Main Workflow](../../app/domains/workflow/engine/main_graph.py) · [PLAN 서브그래프](../../app/domains/workflow/engine/detail_graph.py) · [서버 실행 및 API](../../README.md) · [워크플로우 다이어그램](../../../diagrams/README.md)
