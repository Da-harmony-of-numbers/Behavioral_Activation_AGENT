import AppKit
import WebKit

@main
final class PreviewMain {
    static func main() {
        let app = NSApplication.shared
        let delegate = PreviewAppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        app.run()
    }
}

/// 화면 클릭을 가로채지 않고 Dynamic Island, 상태바, 홈 인디케이터만 그리는 오버레이
final class PassThroughOverlayView: NSView {
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
    override var isFlipped: Bool { true }

    var lightForeground: Bool = false {
        didSet { needsDisplay = true }
    }
    var timeText: String = "9:41" {
        didSet { needsDisplay = true }
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        guard let ctx = NSGraphicsContext.current?.cgContext else { return }
        ctx.saveGState()

        // 1. Dynamic Island (126 x 37 pt, 상단에서 11pt)
        let islandW: CGFloat = 126
        let islandH: CGFloat = 37
        let islandX = (bounds.width - islandW) / 2.0
        let islandRect = NSRect(x: islandX, y: 11, width: islandW, height: islandH)
        let islandPath = NSBezierPath(roundedRect: islandRect, xRadius: islandH / 2, yRadius: islandH / 2)
        NSColor.black.setFill()
        islandPath.fill()

        // 전면 카메라 렌즈 포인트
        let lensRect = NSRect(x: islandRect.maxX - 26, y: 11 + (islandH - 11) / 2, width: 11, height: 11)
        NSColor(calibratedRed: 0.09, green: 0.11, blue: 0.16, alpha: 1.0).setFill()
        NSBezierPath(ovalIn: lensRect).fill()

        // 2. iOS 상태바 (좌측 시각, 우측 안테나/와이파이/배터리)
        let fg: NSColor = lightForeground
            ? NSColor(calibratedWhite: 0.98, alpha: 0.96)
            : NSColor(calibratedRed: 0.10, green: 0.13, blue: 0.12, alpha: 0.92)

        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = .center
        let attrs: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: 15, weight: .semibold),
            .foregroundColor: fg,
            .paragraphStyle: paragraph,
        ]
        let timeRect = NSRect(x: 22, y: 19, width: islandX - 28, height: 20)
        (timeText as NSString).draw(in: timeRect, withAttributes: attrs)

        fg.setFill()
        let rightStart = islandRect.maxX + 18
        for i in 0..<4 {
            let bh = CGFloat(4 + i * 2)
            let bx = rightStart + CGFloat(i) * 4.5
            let by = 33 - bh
            NSBezierPath(roundedRect: NSRect(x: bx, y: by, width: 3, height: bh), xRadius: 1, yRadius: 1).fill()
        }

        if let wifiImg = NSImage(systemSymbolName: "wifi", accessibilityDescription: nil) {
            let cfg = NSImage.SymbolConfiguration(pointSize: 12.5, weight: .semibold)
            if let tinted = wifiImg.withSymbolConfiguration(cfg) {
                let repRect = NSRect(x: rightStart + 22, y: 20.5, width: 16, height: 14)
                tinted.draw(in: repRect, from: .zero, operation: .sourceOver, fraction: 1.0, respectFlipped: true, hints: nil)
                fg.set()
                repRect.fill(using: .sourceAtop)
            }
        }

        let batX = rightStart + 43
        let batRect = NSRect(x: batX, y: 21.5, width: 23, height: 11.5)
        let batOutline = NSBezierPath(roundedRect: batRect, xRadius: 3.2, yRadius: 3.2)
        batOutline.lineWidth = 1.15
        fg.withAlphaComponent(0.45).setStroke()
        batOutline.stroke()

        let capRect = NSRect(x: batRect.maxX + 1.3, y: 25.0, width: 1.6, height: 4.5)
        fg.withAlphaComponent(0.45).setFill()
        NSBezierPath(roundedRect: capRect, xRadius: 0.8, yRadius: 0.8).fill()

        let fillRect = batRect.insetBy(dx: 2.0, dy: 2.0)
        fg.setFill()
        NSBezierPath(roundedRect: fillRect, xRadius: 1.6, yRadius: 1.6).fill()

        // 3. 하단 홈 인디케이터 (134 x 5 pt)
        let homeW: CGFloat = 134
        let homeH: CGFloat = 5
        let homeRect = NSRect(
            x: (bounds.width - homeW) / 2.0,
            y: bounds.height - 8 - homeH,
            width: homeW,
            height: homeH
        )
        let homeColor = lightForeground
            ? NSColor(calibratedWhite: 1.0, alpha: 0.75)
            : NSColor(calibratedWhite: 0.12, alpha: 0.35)
        homeColor.setFill()
        NSBezierPath(roundedRect: homeRect, xRadius: 2.5, yRadius: 2.5).fill()

        ctx.restoreGState()
    }
}

/// 흰색(세라믹 화이트 · 실버) 아이폰 14 Pro 목업 프레임 뷰
final class WhiteMockupPhoneView: NSView {
    override var isFlipped: Bool { true }

    let screenW: CGFloat = 393
    let screenH: CGFloat = 852
    let bezelThickness: CGFloat = 15
    let sideButtonAllowance: CGFloat = 5

    var totalSize: NSSize {
        NSSize(
            width: screenW + bezelThickness * 2 + sideButtonAllowance * 2,
            height: screenH + bezelThickness * 2
        )
    }

    var screenOrigin: NSPoint {
        NSPoint(x: sideButtonAllowance + bezelThickness, y: bezelThickness)
    }

    override func draw(_ dirtyRect: NSRect) {
        super.draw(dirtyRect)
        guard let ctx = NSGraphicsContext.current?.cgContext else { return }
        ctx.saveGState()

        let chassisRect = NSRect(
            x: sideButtonAllowance,
            y: 0,
            width: bounds.width - sideButtonAllowance * 2,
            height: bounds.height
        )

        // 화이트 측면 하드웨어 버튼 (좌측 무음/볼륨, 우측 전원)
        let btnColor = NSColor(calibratedRed: 0.91, green: 0.92, blue: 0.94, alpha: 1.0)
        let btnEdge = NSColor(calibratedWhite: 1.0, alpha: 0.9)
        let leftButtons: [(CGFloat, CGFloat)] = [(136, 28), (184, 54), (250, 54)]
        for (by, bh) in leftButtons {
            let r = NSRect(x: 1.5, y: by, width: 4.5, height: bh)
            let p = NSBezierPath(roundedRect: r, xRadius: 2.2, yRadius: 2.2)
            btnColor.setFill()
            p.fill()
            btnEdge.setStroke()
            p.lineWidth = 0.8
            p.stroke()
        }
        let rightBtn = NSRect(x: bounds.width - 6.0, y: 202, width: 4.5, height: 80)
        let rp = NSBezierPath(roundedRect: rightBtn, xRadius: 2.2, yRadius: 2.2)
        btnColor.setFill()
        rp.fill()
        btnEdge.setStroke()
        rp.lineWidth = 0.8
        rp.stroke()

        // 외곽 화이트 바디 (47pt 화면 코너 + 15pt 베젤 = 62pt 동심원 라운드)
        let outerRadius: CGFloat = 62
        let outerPath = NSBezierPath(roundedRect: chassisRect, xRadius: outerRadius, yRadius: outerRadius)

        // 은은한 세라믹 화이트 그라데이션 바디
        let bodyGradient = NSGradient(colors: [
            NSColor(calibratedRed: 0.995, green: 0.995, blue: 1.0, alpha: 1.0),
            NSColor(calibratedRed: 0.945, green: 0.95, blue: 0.962, alpha: 1.0),
            NSColor(calibratedRed: 0.975, green: 0.978, blue: 0.985, alpha: 1.0),
        ])
        bodyGradient?.draw(in: outerPath, angle: 90)

        // 바깥쪽 순백 하이라이트 림
        NSColor(calibratedWhite: 1.0, alpha: 0.95).setStroke()
        outerPath.lineWidth = 1.6
        outerPath.stroke()

        // 안쪽 실버 챔퍼 라인
        let innerChamfer = chassisRect.insetBy(dx: 3.5, dy: 3.5)
        let chamferPath = NSBezierPath(roundedRect: innerChamfer, xRadius: outerRadius - 3.5, yRadius: outerRadius - 3.5)
        NSColor(calibratedRed: 0.84, green: 0.85, blue: 0.88, alpha: 0.9).setStroke()
        chamferPath.lineWidth = 1.0
        chamferPath.stroke()

        // 디스플레이 경계 얇은 다크 개스킷 링 (실제 화이트 목업 특유의 얇은 이너 베젤)
        let gasketRect = NSRect(
            x: screenOrigin.x - 2.0,
            y: screenOrigin.y - 2.0,
            width: screenW + 4.0,
            height: screenH + 4.0
        )
        let gasketPath = NSBezierPath(roundedRect: gasketRect, xRadius: 49, yRadius: 49)
        NSColor(calibratedRed: 0.12, green: 0.13, blue: 0.14, alpha: 1.0).setFill()
        gasketPath.fill()

        // 상단 수화부 스피커 슬릿
        let speakerRect = NSRect(
            x: (bounds.width - 46) / 2.0,
            y: bezelThickness - 5.5,
            width: 46,
            height: 3.0
        )
        NSColor(calibratedWhite: 0.72, alpha: 0.85).setFill()
        NSBezierPath(roundedRect: speakerRect, xRadius: 1.5, yRadius: 1.5).fill()

        ctx.restoreGState()
    }
}

/// 순수 검은색 배경(#000000)의 단일 스튜디오 캔버스 뷰
final class BlackStageView: NSView {
    override var isFlipped: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.black.setFill()
        dirtyRect.fill()
    }
}

final class PreviewAppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var stageView: BlackStageView!
    private var phoneView: WhiteMockupPhoneView!
    private var controlsContainer: NSView!
    private var webView: WKWebView!
    private var overlayView: PassThroughOverlayView!
    private var clockTimer: Timer?
    private var statusBarWorkItem: DispatchWorkItem?

    private var serverURL: URL {
        if let env = ProcessInfo.processInfo.environment["ACTIVATOR_WEB_URL"],
           let url = URL(string: env) {
            return url
        }
        return URL(string: "http://localhost:3000")!
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMainMenu()

        phoneView = WhiteMockupPhoneView(frame: NSRect(origin: .zero, size: .zero))
        let phoneSize = phoneView.totalSize
        phoneView.frame = NSRect(origin: .zero, size: phoneSize)
        phoneView.wantsLayer = true
        phoneView.layer?.masksToBounds = false
        // 검은 배경 위에서 흰색 목업이 입체적으로 떠 보이도록 은은한 소프트 섀도우 부여
        let shadow = NSShadow()
        shadow.shadowColor = NSColor(calibratedWhite: 1.0, alpha: 0.12)
        shadow.shadowBlurRadius = 36
        shadow.shadowOffset = .zero
        phoneView.shadow = shadow

        let visible = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1600, height: 1050)
        let winW: CGFloat = max(phoneSize.width + 200, 640)
        let winH: CGFloat = min(max(phoneSize.height + 96, 980), visible.height - 20)
        let originX = visible.midX - winW / 2
        let originY = visible.midY - winH / 2

        window = NSWindow(
            contentRect: NSRect(x: originX, y: originY, width: winW, height: winH),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.appearance = NSAppearance(named: .darkAqua)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.backgroundColor = .black
        window.isMovableByWindowBackground = true
        window.minSize = NSSize(width: phoneSize.width + 80, height: phoneSize.height + 56)
        window.title = "Activator — iPhone 14 Pro"
        window.delegate = self

        stageView = BlackStageView(frame: NSRect(x: 0, y: 0, width: winW, height: winH))
        stageView.autoresizingMask = [.width, .height]
        window.contentView = stageView

        stageView.addSubview(phoneView)
        setupScreenAndWebView(in: phoneView)
        setupTopRightControls(in: stageView)
        layoutStage()

        startClock()

        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)
        NSApp.activate(ignoringOtherApps: true)

        loadHome()
    }

    func windowDidResize(_ notification: Notification) {
        layoutStage()
    }

    private func layoutStage() {
        guard let stage = stageView, let phone = phoneView else { return }
        let ps = phone.totalSize
        let px = round((stage.bounds.width - ps.width) / 2.0)
        let py = round(max(34, (stage.bounds.height - ps.height) / 2.0 + 8))
        phone.frame = NSRect(x: px, y: py, width: ps.width, height: ps.height)

        if let controls = controlsContainer {
            controls.frame = NSRect(x: stage.bounds.width - 172, y: 12, width: 156, height: 30)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    private func setupTopRightControls(in stage: NSView) {
        let box = NSView(frame: NSRect(x: 0, y: 12, width: 156, height: 30))
        let resetBtn = makeControlPill(title: "새 사용자", x: 0, width: 76, action: #selector(resetSessionAndReload))
        resetBtn.toolTip = "세션 초기화 후 흰색 로고 스플래시부터 시작 (Cmd+Shift+R)"
        let reloadBtn = makeControlPill(title: "새로고침", x: 82, width: 72, action: #selector(reloadPage))
        reloadBtn.toolTip = "새로고침 (Cmd+R)"
        box.addSubview(resetBtn)
        box.addSubview(reloadBtn)
        stage.addSubview(box)
        self.controlsContainer = box
    }

    private func makeControlPill(title: String, x: CGFloat, width: CGFloat, action: Selector) -> NSButton {
        let btn = NSButton(frame: NSRect(x: x, y: 2, width: width, height: 26))
        btn.title = title
        btn.bezelStyle = .recessed
        btn.isBordered = true
        btn.font = NSFont.systemFont(ofSize: 11.5, weight: .medium)
        btn.contentTintColor = NSColor(calibratedWhite: 0.88, alpha: 1.0)
        btn.target = self
        btn.action = action
        return btn
    }

    private func setupScreenAndWebView(in phone: WhiteMockupPhoneView) {
        let origin = phone.screenOrigin
        let screenW = phone.screenW
        let screenH = phone.screenH

        let screenContainer = NSView(frame: NSRect(x: origin.x, y: origin.y, width: screenW, height: screenH))
        screenContainer.wantsLayer = true
        screenContainer.layer?.cornerRadius = 47
        screenContainer.layer?.masksToBounds = true
        screenContainer.layer?.backgroundColor = NSColor.white.cgColor
        phone.addSubview(screenContainer)

        let userContent = WKUserContentController()
        let safeAreaScript = """
        (function() {
          const injectSafeAreas = () => {
            if (document.getElementById('__ios_preview_safe_area')) return;
            const style = document.createElement('style');
            style.id = '__ios_preview_safe_area';
            style.textContent = `
              :root {
                --ios-safe-top: 59px;
                --ios-safe-bottom: 34px;
              }
              .pt-safe-3 { padding-top: 59px !important; }
              .pb-safe-3 { padding-bottom: 34px !important; }
              ::-webkit-scrollbar { width: 0px; height: 0px; }
            `;
            (document.head || document.documentElement).appendChild(style);
          };
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', injectSafeAreas, { once: true });
          }
          injectSafeAreas();
          new MutationObserver(injectSafeAreas).observe(document.documentElement, { childList: true });
        })();
        """
        userContent.addUserScript(
            WKUserScript(source: safeAreaScript, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )

        let config = WKWebViewConfiguration()
        config.userContentController = userContent
        config.websiteDataStore = .default()

        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: screenW, height: screenH), configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Mobile/15E148 Safari/604.1"
        webView.setValue(false, forKey: "drawsBackground")
        webView.wantsLayer = true
        webView.layer?.backgroundColor = NSColor.white.cgColor
        screenContainer.addSubview(webView)

        overlayView = PassThroughOverlayView(frame: NSRect(x: 0, y: 0, width: screenW, height: screenH))
        screenContainer.addSubview(overlayView)
    }

    private func startClock() {
        let updateTime = { [weak self] in
            let fmt = DateFormatter()
            fmt.dateFormat = "h:mm"
            self?.overlayView?.timeText = fmt.string(from: Date())
        }
        updateTime()
        clockTimer = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { _ in updateTime() }
    }

    @objc private func loadHome() {
        scheduleStatusBarTransition()
        let req = URLRequest(url: serverURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        webView.load(req)
    }

    @objc private func reloadPage() {
        scheduleStatusBarTransition()
        if webView.url != nil {
            webView.reload()
        } else {
            loadHome()
        }
    }

    @objc private func resetSessionAndReload() {
        let store = WKWebsiteDataStore.default()
        let types = WKWebsiteDataStore.allWebsiteDataTypes()
        store.fetchDataRecords(ofTypes: types) { [weak self] records in
            store.removeData(ofTypes: types, for: records) {
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    let startURL = self.serverURL.appendingPathComponent("start")
                    self.scheduleStatusBarTransition()
                    self.webView.load(URLRequest(url: startURL))
                }
            }
        }
    }

    private func scheduleStatusBarTransition() {
        statusBarWorkItem?.cancel()
        overlayView?.lightForeground = false
        let item = DispatchWorkItem { [weak self] in
            self?.overlayView?.lightForeground = true
        }
        statusBarWorkItem = item
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.65, execute: item)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url {
            let scheme = url.scheme?.lowercased() ?? ""
            if scheme == "tel" || scheme == "mailto" {
                NSWorkspace.shared.open(url)
                decisionHandler(.cancel)
                return
            }
            if navigationAction.targetFrame == nil {
                NSWorkspace.shared.open(url)
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Activator Preview 종료", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu

        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "편집")
        editMenu.addItem(withTitle: "실행 취소", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "다시 실행", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "오려두기", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "복사하기", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "붙여넣기", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "전체 선택", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu

        let deviceMenuItem = NSMenuItem()
        mainMenu.addItem(deviceMenuItem)
        let deviceMenu = NSMenu(title: "기기")
        let reloadItem = NSMenuItem(title: "새로고침", action: #selector(reloadPage), keyEquivalent: "r")
        reloadItem.target = self
        deviceMenu.addItem(reloadItem)

        let resetItem = NSMenuItem(title: "새 사용자로 초기화", action: #selector(resetSessionAndReload), keyEquivalent: "R")
        resetItem.keyEquivalentModifierMask = [.command, .shift]
        resetItem.target = self
        deviceMenu.addItem(resetItem)
        deviceMenuItem.submenu = deviceMenu

        NSApp.mainMenu = mainMenu
    }
}
