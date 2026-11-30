<h1 align="center">Activator · 행동활성화 기반 습관·일정 앱</h1>

<p align="center">
  <img src="docs/architecture/activator-banner.png" width="100%" alt="전차 선로와 정류장, 상점 앞 고양이가 있는 3D 광장 목업. 오른쪽 아래에 작은 Activator 로고가 있다." />
</p>

<p align="center">
  <a href="mobile/package.json"><img src="https://img.shields.io/badge/Expo-SDK%2058-262C2A?style=flat-square" alt="Expo SDK 58" /></a>
  <a href="server/pyproject.toml"><img src="https://img.shields.io/badge/LangGraph-1.2.20-306656?style=flat-square" alt="LangGraph 1.2.20" /></a>
  <a href=".nvmrc"><img src="https://img.shields.io/badge/Node.js-24-49594B?style=flat-square" alt="Node.js 24" /></a>
  <a href="server/.python-version"><img src="https://img.shields.io/badge/Python-3.12-41556C?style=flat-square" alt="Python 3.12" /></a>
</p>

<p align="center">
  <a href="#빠른-시작">빠른 시작</a> ·
  <a href="#하루의-흐름">하루의 흐름</a> ·
  <a href="#워크플로우">워크플로우</a> ·
  <a href="#개발-문서">개발 문서</a>
</p>

**Activator는 자신에게 중요한 가치를 오늘 실천할 행동 하나로 옮기는 앱입니다.**
예를 들어 ‘몸을 돌보고 싶다’를 고른 사람은 ‘점심 먹고 5분 걷기’를 첫 행동으로 정할 수 있습니다.
앱에서 제안받거나 직접 적은 행동을 확인하고, 실천할 때를 골라 승인합니다.
완료를 기록한 첫날에는 내 마을의 창에 불이 켜지고 광장에 고양이가 나타납니다.

## 빠른 시작

Node.js 24와 npm, Python 3.12와 uv가 필요합니다. 기본 데모는 API 키 없이 실제 서버와 LangGraph를 실행합니다.
저장소를 내려받은 뒤, 두 터미널을 각각 저장소 루트에서 시작하세요.

**1. 서버 실행**

```sh
cd server
uv sync --frozen
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**2. 앱 실행**

```sh
cd mobile
npm ci
npm run web
```

로컬 기본값은 API 모드이며 서버 주소는 `http://127.0.0.1:8000`입니다.
Expo가 표시한 웹 주소에서 앱을 엽니다. 처음에는 프로필을 입력하고 삶의 영역에서 한 가지 가치를 고르세요.
서버의 요청·응답 형식은 [로컬 API 문서](http://127.0.0.1:8000/docs)에서 확인할 수 있습니다.

## 하루의 흐름

| 사용자 경험 | 앱의 동작 |
| --- | --- |
| 첫 행동 고르기 | 생활 리듬과 가치를 바탕으로 행동을 제안합니다. 원하는 목표나 첫 행동을 직접 적을 수도 있습니다. |
| 실천할 때 정하기 | ‘점심을 먹고 나서’처럼 계기를 고르거나 시각을 지정합니다. 시각을 정하면 가용 시간과 기존 일정을 확인합니다. 기운이 낮은 날에는 5분 이내의 행동이나 휴식을 선택할 수 있습니다. |
| 승인하고 기록하기 | 선택한 행동과 시간을 확인한 뒤 승인합니다. 앱에서 완료를 누르면 서버가 기록과 보상을 한 번 반영합니다. 활동 전후의 느낌은 선택해서 남길 수 있습니다. |
| 다음 행동 고르기 | 회고한 뒤 같은 행동을 이어가거나, 부담을 줄이거나, 다른 행동을 고릅니다. 오늘은 여기서 마칠 수도 있습니다. |

첫 세계 **‘불빛이 연결된 도시’**는 승인한 습관 미션의 모든 단계를 마친 날짜를 셉니다.
첫 실천일에는 창불과 고양이, 두 번째에는 정류장 불빛과 전차, 세 번째에는 나무와 다음 여정 표지가 나타납니다.
광장의 집을 누르면 오늘의 행동을, 정류장을 누르거나 화면을 왼쪽으로 밀면 전체 일정을 볼 수 있습니다. [첫 세계의 장면과 조작](docs/architecture/first-world-gameplay.md)

## 워크플로우

**Habit Agent는 ‘무엇을 할지’, Schedule Agent는 ‘언제 할지’를 제안합니다.** 오늘의 미션은 9개 노드로 구성됩니다.
LangGraph는 사용자가 초안을 확인하는 지점에서 실행을 멈춥니다. 시간을 바꾸면 일정 제안으로, 행동을 줄이면 행동 제안으로 돌아갑니다.
사용자가 승인하면 서버 코드가 초안 버전과 일정 충돌을 다시 확인하고 SQLite에 계획을 저장합니다. [노드 다이어그램](diagrams/native/habit-workflow.svg)

| 구성 | 구현 위치 | 담당하는 일 |
| --- | --- | --- |
| Expo 앱 | [mobile](mobile/) | 온보딩, 일정 확인, 승인·완료·회고, 오프라인 입력 복원 |
| LangGraph | [server/app/domains/workflow/engine](server/app/domains/workflow/engine/) | 습관 미션과 역할별 제안, 사용자 확인 후 재개, 다단계 과업 계획 |
| FastAPI · SQLite | [server/app](server/app/) | 세션과 지원 요청, 요청 재전송 처리, 그래프와 저장소 연결 |
| 첫 세계 | [3D 장면](mobile/src/world/) · [서버 성장 규칙](server/app/domains/world/plaza.py) | 서버가 확정한 실천일을 광장에 반영하고 재방문 시 같은 장면 복원 |

## 개발 문서

- **앱과 서버 실행** · [모바일 환경·실기기 빌드](mobile/README.md) · [모델 연결·서버 설정](server/README.md)
- **에이전트 설계** · [가치에서 첫 행동으로](docs/architecture/value-to-first-action.md) · [다단계 과업 계획](docs/architecture/goal-workflow-integration.md) · [전체 다이어그램](diagrams/README.md)
- **개발과 검증** · [기술 스택](docs/tech-stack.md) · [API 계약](docs/contracts/openapi.json) · [팀 협업 규칙](convention.md) · [자동 검사](.github/workflows/frontend.yml)
