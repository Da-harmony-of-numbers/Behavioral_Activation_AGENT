> 새 목표·일정 흐름은 API 모드의 `/goals`에서 실행합니다. 기존 예시 시나리오는 합성 데이터 검토용입니다.
> 자세한 연결 범위: [통합 계약](../docs/architecture/goal-workflow-integration.md). 고양이 도감과 PHQ-9 입력 화면은 제거했습니다.

# Frontend

Expo 앱에서 느루와 활동 선택·승인·완료·회고를 진행하는 프론트엔드다.
첫 실행에는 온보딩을 표시하고, 이후 실행에는 저장된 설정·활동·대기 입력을 복원한다.

## 실행

Node.js 24와 `package-lock.json`을 기준으로 설치한다.
저장소 루트에서 다음 명령을 실행한다.

```sh
cd mobile
npm ci
cp .env.example .env
npm run web
```

기본값은 서버가 필요 없는 예시 모드다.
설정의 개발용 영역에서 예시 모드와 API 모드를 전환한다.
API 모드는 `.env`의 `EXPO_PUBLIC_API_URL`에 연결한다.
연결에 실패하면 오류와 재시도를 표시하며, 예시 데이터로 대체하지 않는다.

실기기에서는 컴퓨터의 LAN 주소 또는 HTTPS 서버 주소를 사용한다.
휴대폰의 `127.0.0.1`은 개발 컴퓨터를 가리키지 않는다.

## 모바일 개발 빌드

모바일 저장소는 SQLCipher를 사용하는 SQLite이며, 키는 SecureStore에 보관한다.
`app.json`의 `expo-sqlite.useSQLCipher` 설정을 포함한 개발 빌드가 필요하다.
Expo Go 대신 다음 명령으로 해당 플랫폼의 개발 빌드를 생성한다.

```sh
npx expo run:ios
# Android SDK 환경
npx expo run:android
```

iOS에는 Xcode, Android에는 Android SDK 환경이 필요하다.
생성된 `ios/`, `android/` 디렉터리 대신 `app.json`으로 네이티브 설정을 관리한다.
앱 시작 시 암호화 기능을 확인하고, 일반 SQLite에 민감 데이터를 자동 저장하지 않는다.
관련 기준은 [Expo SQLite 문서](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/)를 따른다.

## 입력과 복원

| 입력 | 처리 |
| --- | --- |
| 앱 완료 / 가상 앞 버튼 | 승인된 계획의 ID·버전으로 완료 보고 |
| 승인된 활동이 없는 앞 버튼 / 펫 터치 | 성장 증가 없이 교감 응답 |
| 어려움 / 가상 옆 버튼 | 쉬기·축소·변경 선택창 |
| 도움 / 가상 길게 누르기 | 즉시 지원 화면 표시, 일반 입력 보류 |
| 에너지 선택 | 선택한 값만 기록, 건너뛴 값은 `null` 유지 |

입력은 먼저 로컬 큐에 저장하고 같은 식별자로 전송한다.
서버 응답을 저장한 뒤 화면의 기록·성장을 갱신한다.
저장 실패는 전송을 중지하며, 지원 화면은 저장·통신 완료를 기다리지 않는다.

- 웹: IndexedDB에 세션·예시 상태·입력 큐·온보딩 초안을 저장한다.
- 모바일: 암호화 SQLite에 상태·큐를, SecureStore에 세션 토큰을 저장한다.
- API 기록은 서버 주소와 세션 ID, 예시 기록은 별도 저장 키로 구분한다.
- 재시작·웹 연결 복구·앱 재진입 시 대기 입력을 재전송한다.
- 전송 가능한 대기 입력은 15초 간격으로 재시도한다.
- 서버가 거절한 입력은 현재 상태를 확인한 뒤 새로 선택한다.
- 지원 요청 후 보류된 일반 입력은 자동 재전송하지 않는다.

웹 시연은 합성 데이터와 전용 브라우저 프로필을 사용한다.
웹 저장소는 브라우저 내부 저장이며 OS 보안 저장소와 구분한다.
예시 상태는 설정 → 개발 도구에서 초기화할 수 있다.
예시의 ‘오프라인’은 전송 보류를 재현하며 재실행 시 정상 연결로 복원한다.

## 모듈

| 경로 | 책임 |
| --- | --- |
| `src/app` | 탭·보조 화면·화면 전환 |
| `src/components` | 공통 UI, 활동 선택·회고, 느루 반응 |
| `src/state/SessionProvider.tsx` | 화면의 공통 상태와 입력 API |
| `src/state/sessionEngine.ts` | 선저장, 재전송, 지원 우선 처리, 모드별 상태 |
| `src/state/usePersistentDraft.ts` | 온보딩 단계·입력 복원 |
| `src/state/preview.ts` | 합성 데이터와 예시 응답 |
| `src/storage/persistence*` | 웹 IndexedDB / 모바일 SQLite |
| `src/api` | HTTP 요청, 세션 자격 정보, 생성된 계약 타입 |

## 검증

```sh
npm run lint
npm run typecheck
npm run format:check
npm run test:unit
npx playwright install chromium
npm run test:gui
npm run export:web
```

`test:unit`은 저장·재전송·경합·지원 로직을 검사한다.
`test:gui`는 Expo 서버만 실행하며, 예시 데이터와 모의 API 응답을 사용한다.
화면 캡처와 실패 시 추적 파일은 Playwright 출력 디렉터리에 저장한다.
`test:e2e`의 기존 연결 검사는 별도 FastAPI 서버가 준비된 환경에서 사용한다.

브라우저 검증 대상은 데스크톱과 모바일 웹이다.
네이티브 저장·접근성 검증은 iOS·Android 개발 빌드에서 별도로 수행한다.
실제 BLE, 알림·기기 효과 실행과 ACK, 데스크톱 앱 패키징은 후속 통합 범위다.

[구현 범위](../docs/frontend-mvp.md) · [프로젝트 규칙](../convention.md)
