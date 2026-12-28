import UIKit
import WebKit
import Capacitor
import SwiftUI

// Printing (src/native/windows.ts). A web view has no print window of its own, so a page that is already laid out comes
// here, is drawn as a PDF at its own paper size, and opens the iPhone's print window (which can also save or share it).
@objc(PaperPlugin)
public class PaperPlugin: CAPPlugin, CAPBridgedPlugin, WKNavigationDelegate {
    public let identifier = "PaperPlugin"
    public let jsName = "Paper"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "print", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clock", returnType: CAPPluginReturnPromise)
    ]
    private var page: WKWebView?
    private var waiting: CAPPluginCall?
    private var size = CGSize(width: 595, height: 842)

    @objc func clock(_ call: CAPPluginCall) {
        guard let hex = call.getString("colour"), let n = UInt32(hex.dropFirst(), radix: 16) else { return call.reject("No colour") }
        DispatchQueue.main.async {
            ClockColour.shared.colour = Color(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
            call.resolve()
        }
    }

    @objc func print(_ call: CAPPluginCall) {
        guard let html = call.getString("html") else { return call.reject("Nothing to print") }
        size = CGSize(width: call.getDouble("width") ?? 595, height: call.getDouble("height") ?? 842)
        DispatchQueue.main.async {
            guard let app = self.bridge?.webView, self.waiting == nil else { return call.reject("Already printing") }
            // The app's own settings, so the page's fonts and pictures load from inside the app, without its bridge.
            let settings = app.configuration
            settings.userContentController = WKUserContentController()
            let view = WKWebView(frame: CGRect(origin: .zero, size: self.size), configuration: settings)
            view.navigationDelegate = self
            // Behind the app: a view outside the window doesn't draw.
            app.superview?.insertSubview(view, belowSubview: app)
            self.page = view
            self.waiting = call
            view.loadHTMLString(html, baseURL: self.bridge?.config.localURL)
        }
    }

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // A moment for the fonts, which arrive after the page does.
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 400_000_000)
            self.draw(webView)
        }
    }
    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { end(error.localizedDescription) }
    public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { end(error.localizedDescription) }

    @MainActor private func draw(_ webView: WKWebView) {
        let pages = PaperPages(size: size)
        pages.addPrintFormatter(webView.viewPrintFormatter(), startingAtPageAt: 0)
        let pdf = NSMutableData()
        UIGraphicsBeginPDFContextToData(pdf, CGRect(origin: .zero, size: size), nil)
        let count = pages.numberOfPages
        pages.prepare(forDrawingPages: NSRange(location: 0, length: count))
        for index in 0..<count {
            UIGraphicsBeginPDFPage()
            pages.drawPage(at: index, in: UIGraphicsGetPDFContextBounds())
        }
        UIGraphicsEndPDFContext()

        let info = UIPrintInfo.printInfo()
        info.jobName = waiting?.getString("name") ?? "ELT Suite"
        info.outputType = .general
        let window = UIPrintInteractionController.shared
        window.printInfo = info
        window.printingItem = pdf as Data
        guard count > 0, let screen = bridge?.webView else { return end("Nothing to print") }
        let done: UIPrintInteractionController.CompletionHandler = { _, _, _ in Task { @MainActor in self.end() } }
        // An iPad shows it by a place on the screen; an iPhone takes the whole width and ignores the place.
        if UIDevice.current.userInterfaceIdiom == .pad {
            window.present(from: CGRect(x: screen.bounds.midX, y: 60, width: 1, height: 1), in: screen, animated: true, completionHandler: done)
        } else {
            window.present(animated: true, completionHandler: done)
        }
    }

    @MainActor private func end(_ problem: String? = nil) {
        page?.removeFromSuperview()
        page = nil
        if let problem { waiting?.reject(problem) } else { waiting?.resolve() }
        waiting = nil
    }
}

private final class PaperPages: UIPrintPageRenderer {
    private let size: CGSize
    init(size: CGSize) { self.size = size; super.init() }
    override var paperRect: CGRect { CGRect(origin: .zero, size: size) }
    override var printableRect: CGRect { paperRect }
}
