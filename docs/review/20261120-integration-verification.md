# 목표·일정 워크플로우 통합 검수

검수 기준: 기존 main `98ffb3969af405f40f8055309b405fedc97fc3fe`.
새 코드를 격리한 복사본에서 통합·검사한 뒤 같은 파일을 작업 저장소에 반영합니다.

## 반영

- LangGraph 14개 노드, Director·Analysis 병렬 준비, Act-Planner·Counselor 역할을 가져왔습니다.
- 인증 세션·지원·effects/ACK는 기존 서버를 유지하고 새 요청·재개·완료 API를 연결했습니다.
- 앱의 입력 초안·영속 큐·재시작 복원을 보존하며 목표·일정 화면을 추가했습니다.
- 승인 대기, 단계 완료, 완료 재전송, 지원 복귀를 실제 서버와 연결해 검사했습니다.
- 기존 3종 그림과 코드 이름 병기본, Graph API 추출본을 diagrams/에 보존했습니다.

## 삭제 후보 처리

| 삭제 파일 | 대체 또는 참조 정리 |
|---|---|
| mobile/assets/splash-icon.png | 설정 참조가 없는 자산 제거 |
| mobile/src/assets/neuru.ts | 중립적 ProgressMark 표현으로 교체 |
| mobile/src/components/CatCompanion.tsx | 홈·대화·온보딩에서 ProgressMark 사용 |
| mobile/src/app/(tabs)/collection.tsx | 계획 탭 goals.tsx로 교체 |
| mobile/src/app/assessment.tsx | 설정 링크·탐색·화면 검사 정리 |
| server/app/guidance.py | 새 그래프의 토픽 선택·조건 확인으로 교체 |

기존 DB 마이그레이션 001–004와 사용자 기록은 보존합니다.
평가 데이터의 기존 API·내보내기는 유지하며 평가 화면만 제거했습니다.
과거 설계 문서에는 이력 표시와 현재 설계 링크를 추가했습니다.

## 확인 결과

| 검증 | 결과 |
|---|---|
| 서버 pytest | 54개 통과 |
| 큐·복원 단위 검사 | 10개 통과 |
| 실제 FastAPI + Expo E2E | 데스크톱·모바일 웹 6개 통과 |
| 보존 GUI·MVP 회귀 | 24개 통과·모바일 전용 검사 4개 데스크톱 제외 |
| TypeScript·ESLint·Prettier | 통과 |
| Ruff lint·format | 통과 |
| 실제 FastAPI OpenAPI 일치 검사 | 통과 |
| Expo web export | 통과 |
| Graph API | 부모 14개 업무 노드·30개 엣지, 준비 3개 업무 노드·5개 엣지 |
| 수동 도식 코드 이름 | 14개 일치·한글 유지·텍스트 넘침 0개 |

E2E는 승인 대기 재시작, 두 단계 완료와 보상, 응답 유실 후 동일 입력 재전송,
지원 요청·재시작·명시적 복귀를 실제 API로 검사했습니다.

## 확인 범위

검사는 DemoRoles와 앱·가상 클리커를 사용했습니다.
실제 LLM 공급자, 실물 BLE, OS 알림과 외부 캘린더 연동은 별도 통합 대상입니다.
새 목표 화면은 API 모드에서 동작하며 예시 모드는 이전 합성 시나리오를 유지합니다.
