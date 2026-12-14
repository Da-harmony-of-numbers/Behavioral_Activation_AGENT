# Activator iOS Package & Desktop iPhone Preview (`ios/`)

현재 구현된 최신 `web/`(흰색 로고 `1.5초` 페이드 스플래시, 튜토리얼 페이드인, 3D 세계관, 행동활성화 3노드 워크플로우 UI)을 iOS 환경으로 패키징하여 구동하는 모듈입니다.

## 1. 데스크톱 iPhone 14 Pro 프리뷰 윈도우 (`run-iphone-preview.sh`)

Xcode 버전과 무관하게 macOS에서 즉시 Apple WebKit(`WKWebView`) 엔진과 `iPhone 14 Pro` 규격(`393x852`, Dynamic Island 및 하단 홈 인디케이터 세이프 에어리어) 그대로 실행할 수 있는 단일 윈도우 프리뷰 앱입니다. 검은색 스튜디오 배경 윈도우 중앙에 흰색 아이폰 목업이 배치됩니다.

```bash
./ios/scripts/run-iphone-preview.sh
```

- 단축키: `Cmd + R`(새로고침), `Cmd + Shift + R`(세션 초기화 후 흰색 로고 스플래시부터 재시작), `Cmd + Q`(종료)

## 2. 정식 Xcode iOS Simulator 번들 (`build-sim.sh`)

Xcode 16 이상이 설치된 macOS 15 환경에서 `Activator.app`(`dev.ba.activator`)을 컴파일해 `Simulator.app`에 설치 및 실행합니다.

```bash
./ios/scripts/build-sim.sh
```
