# Activator iOS Simulator Package (`ios/`)

현재 구현된 최신 `web/`(3D 세계관 + 행동활성화 워크플로우 UI + 초기 로고 페이드 스플래시)을 iOS 네이티브 풀스크린 앱 번들(`Activator.app`, `dev.ba.activator`)로 패키징해 Xcode iOS Simulator에서 바로 구동하는 모듈입니다.

## 구성 파일

- `Info.plist`: iOS 앱 메타데이터, `UILaunchScreen`(Dynamic Island / 풀 해상도 활성화), 로컬 서버 통신 허용(`NSAllowsLocalNetworking`)
- `Sources/ActivatorApp.swift`: `UIKit` + `WKWebView` 풀스크린 네이티브 컨테이너(세이프 에어리어 연동, 바운스 제어, 세션 쿠키 유지, `tel:109` 등 시스템 전화 연동, 연결 재시도 화면)
- `scripts/build-sim.sh`: `activator-logo.png`에서 홈 화면 아이콘 자동 추출, `swiftc`(`iphonesimulator` SDK) 빌드, 코드 서명, `Simulator.app` 부팅 및 앱 설치/실행

## 실행 방법

1. 백엔드(`127.0.0.1:8000`)와 웹 서버(`localhost:3000`)를 실행합니다.
2. 아래 스크립트를 실행하면 `iPhone 14 Pro` 시뮬레이터가 열리며 `Activator.app`이 설치 후 자동 실행됩니다.

```bash
./ios/scripts/build-sim.sh
```

다른 시뮬레이터 기기를 지정하려면 `IOS_SIM_DEVICE` 환경변수를 사용합니다.

```bash
IOS_SIM_DEVICE="iPhone 14" ./ios/scripts/build-sim.sh
```
