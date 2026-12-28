import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            ZStack {
                ClockStrip()
                // The site starts under the clock, as it does from the home screen, and runs to the other edges.
                CapacitorView()
                    .ignoresSafeArea(.container, edges: [.horizontal, .bottom])
                    .ignoresSafeArea(.keyboard)
            }
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
