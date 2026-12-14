import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        let win = UIWindow(frame: UIScreen.main.bounds)
        win.backgroundColor = .white
        win.rootViewController = ActivatorViewController()
        win.makeKeyAndVisible()
        self.window = win
        return true
    }
}

final class ActivatorViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    private var errorOverlay: UIView?
    private var useLightStatusBar = false

    override var preferredStatusBarStyle: UIStatusBarStyle {
        useLightStatusBar ? .lightContent : .darkContent
    }

    private var serverURL: URL {
        if let envURL = ProcessInfo.processInfo.environment["ACTIVATOR_WEB_URL"],
           let url = URL(string: envURL) {
            return url
        }
        if let plistURL = Bundle.main.object(forInfoDictionaryKey: "ActivatorServerURL") as? String,
           let url = URL(string: plistURL) {
            return url
        }
        return URL(string: "http://localhost:3000")!
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .white

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let wv = WKWebView(frame: view.bounds, configuration: config)
        wv.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.isOpaque = true
        wv.backgroundColor = .white
        wv.scrollView.backgroundColor = .white
        wv.scrollView.bounces = false
        wv.scrollView.alwaysBounceVertical = false
        wv.scrollView.alwaysBounceHorizontal = false
        // 웹 앱의 viewport-fit=cover 및 env(safe-area-inset-*)가 직접 노치·홈바 여백을 계산한다.
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.allowsBackForwardNavigationGestures = false

        view.addSubview(wv)
        self.webView = wv

        loadApp()
    }

    @objc private func loadApp() {
        errorOverlay?.removeFromSuperview()
        errorOverlay = nil
        useLightStatusBar = false
        setNeedsStatusBarAppearanceUpdate()

        let request = URLRequest(
            url: serverURL,
            cachePolicy: .reloadIgnoringLocalCacheData,
            timeoutInterval: 20
        )
        webView.load(request)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // 흰색 로고 스플래시(1.5초)가 끝난 뒤 어두운 3D 배경에 맞춰 상태바를 밝게 전환한다.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.7) { [weak self] in
            guard let self = self else { return }
            self.useLightStatusBar = true
            UIView.animate(withDuration: 0.35) {
                self.setNeedsStatusBarAppearanceUpdate()
            }
        }
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.allow)
            return
        }
        let scheme = url.scheme?.lowercased() ?? ""
        // 위기 상담 전화(tel:109 등)나 새 창 외부 링크는 iOS 시스템에 위임한다.
        if scheme == "tel" || scheme == "mailto" {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        if navigationAction.targetFrame == nil {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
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
            UIApplication.shared.open(url)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        showRetryOverlay(message: "로컬 Activator 서버(\(serverURL.absoluteString))에 연결하지 못했어요.\n서버가 켜져 있는지 확인한 뒤 다시 시도해 주세요.")
    }

    private func showRetryOverlay(message: String) {
        errorOverlay?.removeFromSuperview()

        let container = UIView(frame: view.bounds)
        container.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.backgroundColor = UIColor(red: 0.965, green: 0.941, blue: 0.882, alpha: 1.0)

        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 16
        stack.alignment = .center
        stack.translatesAutoresizingMaskIntoConstraints = false

        let title = UILabel()
        title.text = "세계를 불러오지 못했어요"
        title.font = .boldSystemFont(ofSize: 22)
        title.textColor = UIColor(red: 0.133, green: 0.196, blue: 0.180, alpha: 1.0)

        let body = UILabel()
        body.text = message
        body.font = .systemFont(ofSize: 15)
        body.textColor = UIColor(red: 0.337, green: 0.396, blue: 0.373, alpha: 1.0)
        body.numberOfLines = 0
        body.textAlignment = .center

        var btnConfig = UIButton.Configuration.filled()
        btnConfig.title = "다시 시도하기"
        btnConfig.baseBackgroundColor = UIColor(red: 0.294, green: 0.482, blue: 0.373, alpha: 1.0)
        btnConfig.baseForegroundColor = .white
        btnConfig.cornerStyle = .large
        btnConfig.contentInsets = NSDirectionalEdgeInsets(top: 12, leading: 24, bottom: 12, trailing: 24)
        let button = UIButton(configuration: btnConfig)
        button.addTarget(self, action: #selector(loadApp), for: .touchUpInside)

        stack.addArrangedSubview(title)
        stack.addArrangedSubview(body)
        stack.addArrangedSubview(button)
        container.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 32),
            stack.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -32),
            stack.centerYAnchor.constraint(equalTo: container.centerYAnchor),
        ])

        view.addSubview(container)
        errorOverlay = container
    }
}
