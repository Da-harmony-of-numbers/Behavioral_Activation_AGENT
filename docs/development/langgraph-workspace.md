# 개발 작업 위치

저장소 루트의 `web/`(게임형 3D 웹 클라이언트), `mobile/`(Expo 클라이언트), `server/`(`Activator API` 및 LangGraph 백엔드)를 함께 사용합니다.
현재 순수 3노드 LangGraph 엔진은 `server/app/domains/workflow/engine/`, HTTP 라우터는 `server/app/domains/workflow/controller.py`에 위치합니다.
실행과 검사는 [서버 안내](../../server/README.md), 설계 명세는 [최소 BA 워크플로우 설계](../architecture/minimal-ba-workflow-design.md), 공식 Graph API 추출 다이어그램은 [main-workflow.png](../../diagrams/native/main-workflow.png) 및 [main-workflow-xray.png](../../diagrams/native/main-workflow-xray.png)를 참고하세요.
