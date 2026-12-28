import SwiftUI
import Capacitor

struct CapacitorView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> SuiteViewController {
        SuiteViewController()
    }

    func updateUIViewController(_ vc: SuiteViewController, context: Context) {}
}
