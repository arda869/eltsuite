import Capacitor
import SwiftUI
import WebKit

// The app's screen, with our own plugins. The others are found by Capacitor (CapApp-SPM/Package.swift).
class SuiteViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PaperPlugin())
        // Two apps, one site: Info.plist says which this is, and the site reads it (whichApp in src/lib/native.ts).
        let which = Bundle.main.object(forInfoDictionaryKey: "ELTApp") as? String == "learner" ? "learner" : "teacher"
        bridge?.webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: "window.ELT_APP = '\(which)'", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
}

// Behind the clock and the battery: the colour of the look the teacher has chosen (AppHost.tsx tells it).
final class ClockColour: ObservableObject {
    static let shared = ClockColour()
    @Published var colour = Color("Paper")
}
struct ClockStrip: View {
    @ObservedObject private var clock = ClockColour.shared
    var body: some View { clock.colour.ignoresSafeArea() }
}
