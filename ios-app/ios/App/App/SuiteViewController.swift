import Capacitor
import SwiftUI

// The app's screen, with our own plugins. The others are found by Capacitor (CapApp-SPM/Package.swift).
class SuiteViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PaperPlugin())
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
