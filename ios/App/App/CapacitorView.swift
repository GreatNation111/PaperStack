import SwiftUI
import Capacitor
import WebKit

// The WKWebView scroll view can draw its own UIKit indicator even when the
// document scrollbar is hidden by CSS. Hide only the outer vertical
// indicator, without disabling scrolling or changing nested HTML readers.
final class PaperStackBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.scrollView.showsVerticalScrollIndicator = false
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        PaperStackBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
